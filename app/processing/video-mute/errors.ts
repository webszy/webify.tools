export type MuteFailureCode =
  | 'unsupported'
  | 'too-large'
  | 'empty'
  | 'corrupt'
  | 'no-video'
  | 'unsupported-codec'
  | 'engine-load-failed'
  | 'probe-failed'
  | 'process-failed'
  | 'copy-failed'
  | 'out-of-memory'
  | 'cancelled'
  | 'output-missing'
  | 'output-unreadable'
  | 'output-has-audio'
  | 'output-invalid'
  | 'download-failed'

const KEYS: Record<MuteFailureCode, string> = {
  unsupported: 'pages.mute.unsupported',
  'too-large': 'pages.mute.tooLarge',
  empty: 'pages.mute.empty',
  corrupt: 'pages.mute.corrupt',
  'no-video': 'pages.mute.noVideo',
  'unsupported-codec': 'pages.mute.unsupportedCodec',
  'engine-load-failed': 'pages.mute.engineFailed',
  'probe-failed': 'pages.mute.audioUnableBody',
  'process-failed': 'pages.mute.processFailed',
  'copy-failed': 'pages.mute.copyFailed',
  'out-of-memory': 'pages.mute.memory',
  cancelled: 'pages.mute.cancelled',
  'output-missing': 'pages.mute.outputMissing',
  'output-unreadable': 'pages.mute.outputUnreadable',
  'output-has-audio': 'pages.mute.outputHasAudio',
  'output-invalid': 'pages.mute.outputInvalid',
  'download-failed': 'pages.mute.downloadFailed',
}

export class VideoMuteError extends Error {
  readonly code: MuteFailureCode

  constructor(code: MuteFailureCode, options?: ErrorOptions) {
    super(code, options)
    this.name = 'VideoMuteError'
    this.code = code
  }
}

export function muteErrorKey(code: MuteFailureCode): string {
  return KEYS[code]
}

export function isMuteCancellation(error: unknown): boolean {
  if (error instanceof VideoMuteError) return error.code === 'cancelled'
  if (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError') return true
  return error instanceof Error && /terminated|was aborted|ffmpeg\.terminate\(\)/i.test(error.message)
}

function isMemoryError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'RangeError' || /out of memory|allocation failed|OOM/i.test(error.message)
}

export function muteFailureCode(error: unknown): MuteFailureCode {
  if (isMuteCancellation(error)) return 'cancelled'
  if (error instanceof VideoMuteError) return error.code
  if (isMemoryError(error)) return 'out-of-memory'
  return 'process-failed'
}
