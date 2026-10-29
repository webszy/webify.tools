import { detectVideoContainer } from '../video-mute/inspect'
import { DESKTOP_VIDEO_BYTE_LIMIT } from '../video-mute/limits'
import { inputVirtualName, PROBE_INPUT_NAME, PROBE_OUTPUT_NAME, type ManagedVirtualFile } from '../video-mute/names'
import { interpretProbe, type ProbeSummary } from '../video-mute/probeVideo'
import { assertActive, deleteManagedFiles, loudnessFailure } from './engine'
import { DEFAULT_TARGET_LUFS, MAX_DURATION_SECONDS, TARGET_LRA, TARGET_TRUE_PEAK, VideoLoudnessError, type LoudnessAnalysis, type LoudnessContext, type LoudnessEngine, type LoudnessMeasurement } from './types'

const DECODER_FAILURE = /Error while decoding|Invalid data found|corrupt decoded frame|Packet corrupt|Error submitting a packet|Unsupported codec|Decoder .* not found|Conversion failed|Error reinitializing filters|Error while filtering/i
const LOG_LIMIT = 32_768

/** Extract a complete loudnorm JSON block, including string -inf for silence. */
export function parseLoudnessLog(log: string): LoudnessMeasurement {
  const blocks = [...log.matchAll(/\{\s*"input_i"\s*:[\s\S]*?\}/g)]
  const last = blocks.at(-1)?.[0]
  if (!last) throw new VideoLoudnessError('analysis-failed')
  let value: Record<string, unknown>
  try { value = JSON.parse(last) }
  catch { throw new VideoLoudnessError('analysis-failed') }
  const number = (key: string) => {
    const raw = value[key]
    if ((typeof raw !== 'string' || !raw.trim()) && typeof raw !== 'number') return Number.NaN
    return Number(raw)
  }
  if (value.input_i === '-inf' || value.input_i === '-Infinity') throw new VideoLoudnessError('silent')
  const measured: LoudnessMeasurement = {
    inputI: number('input_i'), inputTP: number('input_tp'), inputLRA: number('input_lra'),
    inputThresh: number('input_thresh'), targetOffset: number('target_offset'),
  }
  if (!Object.values(measured).every(Number.isFinite) || measured.inputLRA < 0 || measured.inputLRA > 100 || measured.inputI > 10 || measured.inputI < -100 || measured.inputTP > 20 || measured.inputTP < -120 || measured.inputThresh > 10 || measured.inputThresh < -120 || Math.abs(measured.targetOffset) > 100) {
    throw new VideoLoudnessError('analysis-failed')
  }
  return measured
}

export function audioStreamMap(primaryAudioStreamIndex?: number): string {
  if (primaryAudioStreamIndex === undefined) return '0:a:0'
  if (!Number.isSafeInteger(primaryAudioStreamIndex) || primaryAudioStreamIndex < 0) throw new VideoLoudnessError('analysis-failed')
  return `0:${primaryAudioStreamIndex}`
}

export function measurementArgs(name: ManagedVirtualFile, target = DEFAULT_TARGET_LUFS, peak = TARGET_TRUE_PEAK, primaryAudioStreamIndex?: number): string[] {
  return ['-hide_banner', '-nostats', '-v', 'info', '-i', name, '-map', audioStreamMap(primaryAudioStreamIndex), '-vn', '-sn', '-dn', '-af', `loudnorm=I=${target}:TP=${peak}:LRA=${TARGET_LRA}:print_format=json`, '-f', 'null', '-']
}

/** Decode and measure the actual audio stream; never infer loudness from gain. */
export async function measureAudio(engine: LoudnessEngine, name: ManagedVirtualFile, context: LoudnessContext = {}, target = DEFAULT_TARGET_LUFS, peak = TARGET_TRUE_PEAK, primaryAudioStreamIndex?: number): Promise<{ measurement: LoudnessMeasurement, log: string }> {
  assertActive(context)
  let log = ''
  let decoderFailed = false
  const code = await engine.exec(measurementArgs(name, target, peak, primaryAudioStreamIndex), {
    signal: context.signal,
    onLog(message) {
      decoderFailed ||= DECODER_FAILURE.test(message)
      log = `${log}\n${message}`.slice(-LOG_LIMIT)
    },
  })
  assertActive(context)
  // The pinned core can return -1 after producing a complete result (Aborted()).
  if ((code !== 0 && code !== -1) || decoderFailed) throw new VideoLoudnessError('analysis-failed')
  return { measurement: parseLoudnessLog(log), log }
}

export async function readLoudnessProbe(engine: LoudnessEngine, name: ManagedVirtualFile, output: boolean, context: LoudnessContext = {}): Promise<ProbeSummary & Pick<LoudnessAnalysis, 'primaryAudioStreamIndex'>> {
  assertActive(context)
  const probeName = output ? PROBE_OUTPUT_NAME : PROBE_INPUT_NAME
  try { await engine.deleteFile(probeName) }
  catch { /* An absent old probe is clean. */ }
  // Request track indices/default flags for this tool only. Video Mute keeps
  // its existing shared probe fields and stream-selection behavior.
  const code = await engine.ffprobe([
    '-v', 'error', '-show_entries',
    'stream=index,codec_type,codec_name,width,height,duration:stream_disposition=attached_pic,default:format=duration,format_name:format_tags=major_brand',
    '-of', 'json', name, '-o', probeName,
  ], { signal: context.signal })
  assertActive(context)
  const body = await engine.readText(probeName)
  assertActive(context)
  const parsed = interpretProbe(code === -1 && body.trim().startsWith('{') ? 0 : code, body)
  if (!parsed.ok) throw new VideoLoudnessError(output ? 'output-invalid' : parsed.code === 'unsupported-container' ? 'unsupported' : 'corrupt')
  const document = JSON.parse(body) as {
    format?: { duration?: unknown }
    streams: Array<{ index?: unknown, codec_type?: unknown, duration?: unknown, disposition?: { default?: unknown } } | null>
  }
  const audio = document.streams.flatMap((stream, ordinal) => {
    if (stream?.codec_type !== 'audio') return []
    const index = typeof stream.index === 'number' && Number.isSafeInteger(stream.index) && stream.index >= 0 ? stream.index : ordinal
    return [{ index, isDefault: stream.disposition?.default === 1 || stream.disposition?.default === '1' }]
  })
  const primaryAudioStreamIndex = (audio.find(stream => stream.isDefault) ?? audio[0])?.index
  if (!output) {
    // The shared Video Mute summary intentionally prefers video-stream length.
    // Loudnorm decodes the full audio stream, which may outlast that video.
    const durations = [document.format?.duration, ...document.streams
      .filter(stream => stream?.codec_type === 'audio' || stream?.codec_type === 'video')
      .map(stream => stream?.duration)]
    if (durations.some(value => (typeof value === 'number' || typeof value === 'string') && Number(value) > MAX_DURATION_SECONDS)) {
      throw new VideoLoudnessError('too-long')
    }
  }
  return { ...parsed.summary, primaryAudioStreamIndex }
}

export function validateSource(source: ProbeSummary) {
  if ((source.container === 'mp4' && source.codec !== 'h264') || (source.container === 'webm' && !['vp8', 'vp9'].includes(source.codec))) throw new VideoLoudnessError('unsupported')
  if (!source.audioCount) throw new VideoLoudnessError('no-audio')
  if (!source.duration) throw new VideoLoudnessError('analysis-failed')
  if (source.duration > MAX_DURATION_SECONDS) throw new VideoLoudnessError('too-long')
}

export async function analyzeLoudness(bytes: Uint8Array, engine: LoudnessEngine, context: LoudnessContext = {}): Promise<LoudnessAnalysis> {
  try {
    assertActive(context)
    if (!bytes.byteLength) throw new VideoLoudnessError('empty')
    if (bytes.byteLength > DESKTOP_VIDEO_BYTE_LIMIT) throw new VideoLoudnessError('too-large')
    const header = new Uint8Array(Math.min(bytes.byteLength, 4096))
    header.set(bytes.subarray(0, header.byteLength))
    const detected = await detectVideoContainer(new Blob([header.buffer]))
    assertActive(context)
    if (detected !== 'MP4' && detected !== 'WebM') throw new VideoLoudnessError('unsupported')
    const name = inputVirtualName(detected === 'MP4' ? 'mp4' : 'webm')
    context.onPhase?.('analyzing')
    await engine.writeFile(name, bytes)
    assertActive(context)
    const source = await readLoudnessProbe(engine, name, false, context)
    if ((source.container === 'mp4') !== (detected === 'MP4')) throw new VideoLoudnessError('unsupported')
    validateSource(source)
    const { measurement } = await measureAudio(engine, name, context, DEFAULT_TARGET_LUFS, TARGET_TRUE_PEAK, source.primaryAudioStreamIndex)
    return { source, measurement, primaryAudioStreamIndex: source.primaryAudioStreamIndex }
  }
  catch (error) { throw loudnessFailure(error, 'analysis-failed') }
  finally { await deleteManagedFiles(engine) }
}
