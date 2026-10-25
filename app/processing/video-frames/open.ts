import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { VideoMetadata } from '../video-frame-extractor/types'

export const VIDEO_TIMEOUT = 15000
export const UNSUPPORTED_VIDEO_MESSAGE = 'This video format isn’t supported by your browser.'
export const METADATA_FAILED_MESSAGE = 'Unable to read this video. Try another video.'

/**
 * Bounded wait for a media element to reach a usable state.
 *
 * Every listener, timer and abort hook is removed on the way out, so a failed
 * or cancelled wait can never keep the element alive.
 */
export function waitForVideo(
  video: HTMLVideoElement,
  ready: () => boolean,
  events: string[],
  signal: AbortSignal | undefined,
  message: string,
  begin?: () => void,
  timeoutMs: number = VIDEO_TIMEOUT,
): Promise<void> {
  throwIfProcessingAborted(signal)
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer)
      for (const event of events) video.removeEventListener(event, check)
      video.removeEventListener('error', fail)
      signal?.removeEventListener('abort', abort)
    }
    const finish = (error?: ProcessingError) => { cleanup(); if (error) reject(error); else resolve() }
    const check = () => { if (video.error) fail(); else if (ready()) finish() }
    const fail = () => finish(new ProcessingError('unsupported-format', UNSUPPORTED_VIDEO_MESSAGE, { cause: video.error }))
    const abort = () => finish(new ProcessingError('cancelled', 'Processing cancelled', { cause: signal?.reason }))
    const timer = setTimeout(() => finish(new ProcessingError('processing-failed', message)), timeoutMs)
    for (const event of events) video.addEventListener(event, check)
    video.addEventListener('error', fail)
    signal?.addEventListener('abort', abort, { once: true })
    try { begin?.(); check() }
    catch (cause) { finish(new ProcessingError('processing-failed', message, { cause })) }
  })
}

export interface OpenVideoOptions {
  /**
   * Keep the element in the document, hidden. Some mobile browsers decode and
   * seek detached videos unreliably; callers that can afford one hidden node
   * opt in, everyone else keeps the original detached behaviour.
   */
  attach?: boolean
}

export interface VideoSource {
  video: HTMLVideoElement
  metadata: VideoMetadata
  dispose: () => void
}

/**
 * Open a local file in a private video element. The caller owns the returned
 * source and must call `dispose`, which revokes the Blob URL and detaches the
 * element. Nothing is uploaded.
 */
export async function openVideo(file: File, signal?: AbortSignal, options: OpenVideoOptions = {}): Promise<VideoSource> {
  throwIfProcessingAborted(signal)
  if (!file.size) throw new ProcessingError('invalid-input', 'This video is empty. Choose another video.')
  const video = document.createElement('video')
  video.preload = 'auto'
  video.muted = true
  video.playsInline = true
  const url = URL.createObjectURL(file)
  if (options.attach) {
    video.setAttribute('aria-hidden', 'true')
    video.tabIndex = -1
    video.style.cssText = 'position:fixed;left:-2px;top:-2px;width:2px;height:2px;opacity:0;pointer-events:none;'
    document.body.append(video)
  }
  const dispose = () => {
    try {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    finally {
      URL.revokeObjectURL(url)
      video.remove()
    }
  }
  try {
    await waitForVideo(video, () => video.readyState >= 1, ['loadedmetadata'], signal, METADATA_FAILED_MESSAGE, () => {
      video.src = url
      video.load()
    })
    const { duration, videoWidth, videoHeight } = video
    if (!Number.isFinite(duration) || duration <= 0 || !videoWidth || !videoHeight) {
      throw new ProcessingError('unsupported-format', 'Unable to read the video duration or dimensions. Try another video.')
    }
    return { video, metadata: { duration, videoWidth, videoHeight }, dispose }
  }
  catch (error) { dispose(); throw error }
}

export async function readVideoMetadata(file: File, signal?: AbortSignal): Promise<VideoMetadata> {
  const source = await openVideo(file, signal)
  try { throwIfProcessingAborted(signal); return source.metadata }
  finally { source.dispose() }
}
