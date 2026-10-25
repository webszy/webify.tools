import type { VideoContainer } from './inspect'
import { deleteManagedFiles, type EngineProgress, type VideoEngine } from './ffmpegClient'
import { VideoMuteError, type MuteFailureCode } from './errors'
import { inputVirtualName, outputVirtualName, PROBE_INPUT_NAME, PROBE_OUTPUT_NAME, type ManagedVirtualFile } from './names'
import { interpretProbe, probeArgs, type ProbeRejection, type ProbeSummary } from './probeVideo'
import { removeAudioArgs } from './removeAudio'
import { validateMutedOutput } from './validateVideoOutput'

export interface MuteOutput {
  bytes: Uint8Array
  summary: ProbeSummary
  source: ProbeSummary
}

function headerContainer(container: VideoContainer | undefined): 'mp4' | 'webm' | 'mov' | 'unknown' {
  if (container === 'WebM') return 'webm'
  if (container === 'MP4') return 'mp4'
  if (container === 'MOV') return 'mov'
  return 'unknown'
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new VideoMuteError('cancelled')
}

/** Probe rejection stays distinct from "no audio". A bad source file is corrupt. */
function rejectionCode(kind: 'source' | 'output', code: ProbeRejection): MuteFailureCode {
  if (kind === 'output') return code === 'corrupt' || code === 'unreadable' ? 'output-unreadable' : 'output-invalid'
  if (code === 'unsupported-container') return 'unsupported'
  if (code === 'no-video') return 'no-video'
  if (code === 'corrupt') return 'corrupt'
  return 'probe-failed'
}

async function readProbe(
  engine: VideoEngine,
  mediaName: ManagedVirtualFile,
  probeName: typeof PROBE_INPUT_NAME | typeof PROBE_OUTPUT_NAME,
  signal: AbortSignal | undefined,
  kind: 'source' | 'output',
): Promise<ProbeSummary> {
  let exitCode: number
  try {
    exitCode = await engine.ffprobe(probeArgs(mediaName, probeName), { signal })
  }
  catch (error) {
    if (error instanceof VideoMuteError) throw error
    throw new VideoMuteError(kind === 'source' ? 'probe-failed' : 'output-unreadable', { cause: error })
  }
  throwIfAborted(signal)
  let body: string
  try {
    body = await engine.readText(probeName)
  }
  catch (error) {
    throw new VideoMuteError(kind === 'source' ? (exitCode === 0 ? 'probe-failed' : 'corrupt') : 'output-unreadable', { cause: error })
  }
  // This core writes the JSON file and then aborts with -1. A complete
  // document is the result. An empty object plus a non-zero exit means
  // FFprobe rejected the file ("moov atom not found"), which is corrupt input.
  const trimmed = body.trim()
  const parsed = interpretProbe(exitCode === -1 && trimmed.startsWith('{') ? 0 : exitCode, trimmed)
  if (parsed.ok) return parsed.summary
  if (parsed.code === 'unreadable' && exitCode !== 0) {
    throw new VideoMuteError(kind === 'source' ? 'corrupt' : 'output-unreadable')
  }
  throw new VideoMuteError(rejectionCode(kind, parsed.code))
}

/** Writes the file under a fixed virtual name, probes it, then deletes the virtual files. */
export async function inspectVideo(
  bytes: Uint8Array,
  detected: VideoContainer | undefined,
  engine: VideoEngine,
  signal?: AbortSignal,
): Promise<ProbeSummary> {
  const hinted = headerContainer(detected)
  if (hinted === 'mov') throw new VideoMuteError('unsupported')
  if (!bytes.byteLength) throw new VideoMuteError('empty')
  try {
    throwIfAborted(signal)
    const inputName = inputVirtualName(hinted === 'unknown' ? 'unknown' : hinted)
    await engine.writeFile(inputName, bytes)
    return await readProbe(engine, inputName, PROBE_INPUT_NAME, signal, 'source')
  }
  finally {
    await deleteManagedFiles(engine)
  }
}

/**
 * Stream-copies the first real video stream. The returned bytes are a copy
 * that outlives the virtual file, and only after output validation succeeds.
 */
export async function removeVideoAudio(
  bytes: Uint8Array,
  source: ProbeSummary,
  engine: VideoEngine,
  signal?: AbortSignal,
  onProgress?: EngineProgress,
  onPhase?: (phase: 'removing' | 'validating') => void,
): Promise<MuteOutput> {
  if (source.audioCount < 1) throw new VideoMuteError('process-failed')
  const outputName = outputVirtualName(source.container)
  try {
    throwIfAborted(signal)
    const inputName = inputVirtualName(source.container)
    await engine.writeFile(inputName, bytes)
    onPhase?.('removing')
    const exitCode = await engine.exec(removeAudioArgs(inputName, outputName, source.videoStreamIndex), { signal, onProgress })
    throwIfAborted(signal)
    // The pinned core also reports -1 on a completed command; positive codes
    // and timeout codes are failures even if a partial output file exists.
    if (exitCode !== 0 && exitCode !== -1) throw new VideoMuteError('copy-failed')
    let produced: Uint8Array | undefined
    try {
      produced = await engine.readFile(outputName)
    }
    catch {
      produced = undefined
    }
    if (!produced?.byteLength) throw new VideoMuteError(exitCode === 0 ? 'output-missing' : 'copy-failed')
    onPhase?.('validating')
    throwIfAborted(signal)
    const summary = await readProbe(engine, outputName, PROBE_OUTPUT_NAME, signal, 'output')
    const validation = validateMutedOutput(source, summary)
    if (!validation.ok) throw new VideoMuteError(validation.code ?? 'output-invalid')
    return { bytes: produced, summary, source }
  }
  finally {
    await deleteManagedFiles(engine)
  }
}
