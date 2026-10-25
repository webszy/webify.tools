import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { createFrameProbe } from '../video-frames/frame-probe'
import { openVideo, type VideoSource } from '../video-frames/open'
import { seekVideoFrame } from '../video-frames/seek'
import { ThumbnailError } from './errors'
import { thumbnailOutputSize } from './crop'

export interface CapturedFrame {
  /** Full-resolution snapshot of the frame that was on screen. */
  image: HTMLCanvasElement
  width: number
  height: number
  /** The moment the user asked for. */
  requestedTime: number
  /** The moment the browser actually presented, when it reports one. */
  actualTime: number
  dispose: () => void
}

/** Bounded wait for the browser to paint the frame it just seeked to. */
function settleAfterSeek(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 16)
      return
    }
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, 250)
    requestAnimationFrame(() => requestAnimationFrame(finish))
  })
}

/**
 * Captures the frame at a requested time from a private, silent video element,
 * so the player the user is watching is never disturbed.
 *
 * One instance belongs to one page session: the element and its Blob URL are
 * reused for every capture of the same file and released by `dispose`.
 */
export class FrameCapturer {
  private source?: VideoSource
  private file?: File
  private generation = 0
  private probe?: (source: CanvasImageSource) => boolean
  /** Captures are serialised: two seeks on one element would race. */
  private chain: Promise<unknown> = Promise.resolve()

  capture(file: File, time: number, signal?: AbortSignal): Promise<CapturedFrame> {
    const run = this.chain.then(
      () => this.captureNow(file, time, signal),
      () => this.captureNow(file, time, signal),
    )
    this.chain = run.then(() => undefined, () => undefined)
    return run
  }

  dispose(): void {
    this.generation++
    this.source?.dispose()
    this.source = undefined
    this.file = undefined
  }

  private async videoFor(file: File, signal?: AbortSignal): Promise<HTMLVideoElement> {
    if (this.source && this.file === file) return this.source.video
    // A different file invalidates the previous element and its Blob URL.
    this.dispose()
    const generation = this.generation
    const source = await openVideo(file, signal, { attach: true })
    if (generation !== this.generation || signal?.aborted) {
      source.dispose()
      throw new ProcessingError('cancelled', 'Processing cancelled')
    }
    this.source = source
    this.file = file
    return source.video
  }

  private async captureNow(file: File, time: number, signal?: AbortSignal): Promise<CapturedFrame> {
    throwIfProcessingAborted(signal)
    const video = await this.videoFor(file, signal)
    throwIfProcessingAborted(signal)
    const requested = Number.isFinite(time) ? Math.max(0, time) : 0

    let presented: boolean | undefined
    try {
      ({ presented } = await seekVideoFrame(video, requested, { signal, waitForPresentedFrame: true }))
    }
    catch (cause) {
      if (cause instanceof ProcessingError && (cause.code === 'cancelled' || cause.code === 'unsupported-format')) throw cause
      throw new ThumbnailError('frame', 'Unable to seek to this moment in the video.', { cause })
    }
    throwIfProcessingAborted(signal)
    // A browser that never confirms a presented frame gets two paint turns
    // instead of an unbounded wait.
    if (presented === false) await settleAfterSeek()
    throwIfProcessingAborted(signal)

    const { videoWidth, videoHeight } = video
    if (!Number.isSafeInteger(videoWidth) || !Number.isSafeInteger(videoHeight) || videoWidth < 1 || videoHeight < 1) {
      throw new ThumbnailError('frame', 'This video frame has no usable size.')
    }
    const { width, height } = thumbnailOutputSize({ x: 0, y: 0, width: videoWidth, height: videoHeight })

    this.probe ??= createFrameProbe()
    // An element that never presented a frame draws nothing at all.
    if (!this.probe(video)) {
      throw new ThumbnailError('frame', 'The video did not decode a frame at this moment.')
    }

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) {
      canvas.width = 0
      canvas.height = 0
      throw new ThumbnailError('canvas', 'This browser could not capture the video frame.')
    }
    try {
      context.drawImage(video, 0, 0, width, height)
    }
    catch (cause) {
      canvas.width = 0
      canvas.height = 0
      throw new ThumbnailError('frame', 'Unable to copy the video frame.', { cause })
    }
    // The snapshot must not be an empty (fully transparent) capture.
    if (!this.probe(canvas)) {
      canvas.width = 0
      canvas.height = 0
      throw new ThumbnailError('frame', 'The captured frame was empty. Try another moment.')
    }

    return {
      image: canvas,
      width,
      height,
      requestedTime: requested,
      actualTime: Number.isFinite(video.currentTime) ? video.currentTime : requested,
      dispose: () => {
        canvas.width = 0
        canvas.height = 0
      },
    }
  }
}
