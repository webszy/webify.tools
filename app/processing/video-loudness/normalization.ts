import { inputVirtualName, outputVirtualName, type ManagedVirtualFile } from '../video-mute/names'
import type { ProbeSummary } from '../video-mute/probeVideo'
import { audioStreamMap, measureAudio, readLoudnessProbe, validateSource } from './analysis'
import { assertActive, deleteManagedFiles, loudnessFailure } from './engine'
import { DEFAULT_TARGET_LUFS, DIRECTION_TOLERANCE_LU, DURATION_TOLERANCE_MS, MAX_TARGET_LUFS, MIN_TARGET_LUFS, TARGET_LRA, TARGET_TOLERANCE_LU, TARGET_TRUE_PEAK, VideoLoudnessError, type LoudnessAnalysis, type LoudnessContext, type LoudnessEngine, type LoudnessMeasurement, type LoudnessMode, type LoudnessOutput } from './types'

export function validateTarget(target: number): boolean {
  return Number.isFinite(target) && target >= MIN_TARGET_LUFS && target <= MAX_TARGET_LUFS
}

export function directionIssue(original: number, target: number, mode: LoudnessMode): 'at-target' | 'direction' | undefined {
  if (!Number.isFinite(original) || !validateTarget(target)) return 'direction'
  if (Math.abs(target - original) <= DIRECTION_TOLERANCE_LU) return 'at-target'
  if (mode === 'increase' ? target < original : target > original) return 'direction'
  return undefined
}

/** All filter values are finite, bounded numeric values, never user text. */
export function normalizationArgs(input: ManagedVirtualFile, output: ManagedVirtualFile, source: ProbeSummary, measured: LoudnessMeasurement, target: number, peak: number, primaryAudioStreamIndex?: number): string[] {
  if (!validateTarget(target) || !Number.isFinite(peak) || peak < -9 || peak > TARGET_TRUE_PEAK || !Object.values(measured).every(Number.isFinite)) throw new VideoLoudnessError('target-invalid')
  const filter = `loudnorm=I=${target}:TP=${peak}:LRA=${TARGET_LRA}:measured_I=${measured.inputI}:measured_TP=${measured.inputTP}:measured_LRA=${measured.inputLRA}:measured_thresh=${measured.inputThresh}:offset=${measured.targetOffset}:linear=true:print_format=json`
  return [
    '-y', '-hide_banner', '-nostats', '-v', 'info', '-i', input,
    '-map', `0:${source.videoStreamIndex}`, '-map', audioStreamMap(primaryAudioStreamIndex), '-map_metadata', '-1', '-map_chapters', '-1',
    '-c:v', 'copy', '-sn', '-dn', '-af', filter, '-ar', '48000',
    '-c:a', source.container === 'mp4' ? 'aac' : 'libopus', '-b:a', '192k',
    ...(source.container === 'mp4' ? ['-movflags', '+faststart'] : []), output,
  ]
}

export function validateLoudnessOutput(source: ProbeSummary, output: ProbeSummary): boolean {
  return source.container === output.container && source.codec === output.codec && source.width === output.width && source.height === output.height
    && output.videoCount === 1 && output.audioCount === 1 && output.subtitleCount === 0 && output.dataCount === 0
    && output.audioCodecs[0] === (output.container === 'mp4' ? 'aac' : 'opus')
    && Boolean(source.duration && output.duration && Math.abs(source.duration - output.duration) <= DURATION_TOLERANCE_MS / 1000)
}

export async function normalizeLoudness(bytes: Uint8Array, analysis: LoudnessAnalysis, target: number, mode: LoudnessMode, engine: LoudnessEngine, context: LoudnessContext = {}): Promise<LoudnessOutput> {
  try {
    assertActive(context)
    if (!validateTarget(target)) throw new VideoLoudnessError('target-invalid')
    if (directionIssue(analysis.measurement.inputI, target, mode)) throw new VideoLoudnessError('direction')
    validateSource(analysis.source)
    const input = inputVirtualName(analysis.source.container)
    const output = outputVirtualName(analysis.source.container)
    await engine.writeFile(input, bytes)
    assertActive(context)
    // Lossy audio coding can overshoot the filter's ceiling. Leave headroom,
    // remeasure the encoded file and retry with a lower ceiling when needed.
    let peak = TARGET_TRUE_PEAK - 0.5
    for (let attempt = 0; attempt < 3; attempt++) {
      context.onPhase?.('analyzing')
      // target_offset belongs to this target AND ceiling. Recompute it after
      // a custom target change rather than reusing the initial -16 LUFS pass.
      const first = await measureAudio(engine, input, context, target, peak, analysis.primaryAudioStreamIndex)
      if (directionIssue(first.measurement.inputI, target, mode)) throw new VideoLoudnessError('direction')
      context.onPhase?.('normalizing')
      let log = ''
      let conversionFailed = false
      const code = await engine.exec(normalizationArgs(input, output, analysis.source, first.measurement, target, peak, analysis.primaryAudioStreamIndex), {
        signal: context.signal,
        onLog(message) {
          conversionFailed ||= /Conversion failed|Error while|Invalid data found|Error submitting|Packet corrupt/i.test(message)
          log = `${log}\n${message}`.slice(-32_768)
        },
      })
      assertActive(context)
      if ((code !== 0 && code !== -1) || conversionFailed) throw new VideoLoudnessError('process-failed')
      const normalizationValue = log.match(/"normalization_type"\s*:\s*"(linear|dynamic)"/)?.[1]
      if (normalizationValue !== 'linear' && normalizationValue !== 'dynamic') throw new VideoLoudnessError('process-failed')
      const normalization = normalizationValue
      context.onPhase?.('verifying')
      const summary = await readLoudnessProbe(engine, output, true, context)
      if (!validateLoudnessOutput(analysis.source, summary)) throw new VideoLoudnessError('output-invalid')
      const { measurement: actual } = await measureAudio(engine, output, context, DEFAULT_TARGET_LUFS, TARGET_TRUE_PEAK, summary.primaryAudioStreamIndex)
      if (actual.inputTP > TARGET_TRUE_PEAK) {
        peak -= actual.inputTP - TARGET_TRUE_PEAK + 0.25
        if (peak < -9) throw new VideoLoudnessError('output-invalid')
        continue
      }
      // A constrained dynamic normalization may miss the requested loudness;
      // publish the real reading only when it still moves in the right direction.
      const delta = actual.inputI - first.measurement.inputI
      if (mode === 'increase' ? delta <= 0 : delta >= 0) throw new VideoLoudnessError('output-invalid')
      const produced = await engine.readFile(output)
      assertActive(context)
      if (!produced.byteLength) throw new VideoLoudnessError('output-invalid')
      return { bytes: produced, summary, original: first.measurement, actual, target, normalization, limited: Math.abs(actual.inputI - target) > TARGET_TOLERANCE_LU }
    }
    throw new VideoLoudnessError('output-invalid')
  }
  catch (error) { throw loudnessFailure(error, 'process-failed') }
  finally { await deleteManagedFiles(engine) }
}
