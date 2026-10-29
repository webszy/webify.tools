import { createVideoEngine, deleteManagedFiles } from '../video-mute/ffmpegClient'
import { isMuteCancellation, VideoMuteError } from '../video-mute/errors'
import { type LoudnessContext, type LoudnessEngine, type LoudnessErrorCode, VideoLoudnessError } from './types'

/** The existing wrapper owns one dedicated, single-thread FFmpeg Worker. */
export function createLoudnessEngine(): LoudnessEngine {
  try {
    return createVideoEngine()
  }
  catch (error) {
    throw loudnessFailure(error, 'engine-failed')
  }
}

export function assertActive(context: LoudnessContext = {}) {
  if (context.signal?.aborted) throw new VideoLoudnessError('cancelled')
}

/** Public errors contain stable codes, never FFmpeg logs or source metadata. */
export function loudnessFailure(error: unknown, fallback: LoudnessErrorCode): VideoLoudnessError {
  if (error instanceof VideoLoudnessError) return error
  if (isMuteCancellation(error)) return new VideoLoudnessError('cancelled')
  if (error instanceof VideoMuteError && error.code === 'engine-load-failed') return new VideoLoudnessError('engine-failed')
  return new VideoLoudnessError(fallback)
}

export { deleteManagedFiles }
export { analyzeLoudness } from './analysis'
export { normalizeLoudness, directionIssue, validateTarget } from './normalization'
