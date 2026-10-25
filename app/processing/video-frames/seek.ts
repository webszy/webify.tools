import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { waitForVideo, VIDEO_TIMEOUT } from './open'
import { lastFrameTime } from './sampling'

/** A seek that never settles is a failure, not an infinite spinner. */
export const SEEK_TIMEOUT_MESSAGE = 'Unable to read a frame from this video. Try another video.'
/** Bounded wait for `requestVideoFrameCallback`; browsers that never fire it stay fast. */
export const PRESENTED_FRAME_TIMEOUT = 1200

export interface SeekVideoFrameOptions {
  signal?: AbortSignal
  timeoutMs?: number
  /**
   * Additionally wait for `requestVideoFrameCallback` to report the new frame
   * as presented. Bounded and non-fatal: a timeout reports `presented: false`
   * so the caller can stop asking for a browser that never confirms.
   */
  waitForPresentedFrame?: boolean
}

export interface SeekVideoFrameResult {
  /** `true`/`false` when a presented-frame confirmation was requested, else `undefined`. */
  presented: boolean | undefined
}

interface VideoFrameCallbackHost {
  requestVideoFrameCallback?: (callback: () => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

/**
 * Wait for one rendered frame, bounded. Resolves `false` instead of rejecting
 * when the browser stays silent, because `seeked` plus `readyState >= 2` is
 * already enough to draw; this is only extra confirmation.
 */
function waitForPresentedFrame(video: HTMLVideoElement, signal: AbortSignal | undefined, timeoutMs: number): Promise<boolean> {
  const host = video as HTMLVideoElement & VideoFrameCallbackHost
  if (typeof host.requestVideoFrameCallback !== 'function') return Promise.resolve(false)
  throwIfProcessingAborted(signal)
  return new Promise((resolve, reject) => {
    let handle: number | undefined
    const cleanup = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      if (handle !== undefined) host.cancelVideoFrameCallback?.(handle)
    }
    const abort = () => { cleanup(); reject(new ProcessingError('cancelled', 'Processing cancelled', { cause: signal?.reason })) }
    const timer = setTimeout(() => { cleanup(); resolve(false) }, timeoutMs)
    signal?.addEventListener('abort', abort, { once: true })
    try {
      handle = host.requestVideoFrameCallback!(() => { cleanup(); resolve(true) })
    }
    catch (cause) {
      cleanup()
      reject(new ProcessingError('processing-failed', SEEK_TIMEOUT_MESSAGE, { cause }))
    }
  })
}

/**
 * Move a video to `time` and wait until the frame there can be drawn.
 *
 * Seeking to the current position (very common at 0s) may never emit `seeked`,
 * so an already-current, decoded element resolves immediately. Every caller must
 * seek one element serially; nothing here guards against concurrent seeks.
 */
export async function seekVideoFrame(
  video: HTMLVideoElement,
  time: number,
  options: SeekVideoFrameOptions = {},
): Promise<SeekVideoFrameResult> {
  const { signal, timeoutMs = VIDEO_TIMEOUT, waitForPresentedFrame: confirm = false } = options
  throwIfProcessingAborted(signal)
  const requested = Number.isFinite(time) ? Math.max(0, time) : 0
  const target = Math.min(requested, lastFrameTime(video.duration))
  const sameTime = Math.abs(video.currentTime - target) < 0.00001
  await waitForVideo(
    video,
    () => !video.seeking && video.readyState >= 2,
    ['seeked', 'loadeddata', 'canplay'],
    signal,
    SEEK_TIMEOUT_MESSAGE,
    sameTime ? undefined : () => { video.currentTime = target },
    timeoutMs,
  )
  throwIfProcessingAborted(signal)
  if (!confirm) return { presented: undefined }
  const presented = await waitForPresentedFrame(video, signal, Math.min(PRESENTED_FRAME_TIMEOUT, timeoutMs))
  throwIfProcessingAborted(signal)
  return { presented }
}
