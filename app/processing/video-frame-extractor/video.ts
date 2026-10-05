import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { lastFrameTime } from './timestamps'
import type { VideoMetadata } from './types'

const VIDEO_TIMEOUT = 15000
const unsupportedMessage = 'This video format isn’t supported by your browser.'

function waitForVideo(
  video: HTMLVideoElement,
  ready: () => boolean,
  events: string[],
  signal: AbortSignal | undefined,
  message: string,
  begin?: () => void,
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
    const fail = () => finish(new ProcessingError('unsupported-format', unsupportedMessage, { cause: video.error }))
    const abort = () => finish(new ProcessingError('cancelled', 'Processing cancelled', { cause: signal?.reason }))
    const timer = setTimeout(() => finish(new ProcessingError('processing-failed', message)), VIDEO_TIMEOUT)
    for (const event of events) video.addEventListener(event, check)
    video.addEventListener('error', fail)
    signal?.addEventListener('abort', abort, { once: true })
    try { begin?.(); check() }
    catch (cause) { finish(new ProcessingError('processing-failed', message, { cause })) }
  })
}

export async function openVideo(file: File, signal?: AbortSignal) {
  throwIfProcessingAborted(signal)
  if (!file.size) throw new ProcessingError('invalid-input', 'This video is empty. Choose another video.')
  const video = document.createElement('video')
  video.preload = 'auto'
  video.muted = true
  video.playsInline = true
  const url = URL.createObjectURL(file)
  const dispose = () => {
    try {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
    finally { URL.revokeObjectURL(url) }
  }
  try {
    await waitForVideo(video, () => video.readyState >= 1, ['loadedmetadata'], signal, 'Unable to read this video. Try another video.', () => {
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

export async function seekVideo(video: HTMLVideoElement, timestamp: number, signal?: AbortSignal): Promise<void> {
  throwIfProcessingAborted(signal)
  const target = Math.max(0, Math.min(timestamp, lastFrameTime(video.duration)))
  const sameTime = Math.abs(video.currentTime - target) < 0.00001
  // Seeking to the current time (especially zero) need not emit seeked.
  await waitForVideo(video, () => !video.seeking && video.readyState >= 2, ['seeked', 'loadeddata', 'canplay'], signal,
    'Unable to read a frame from this video. Try another video.',
    sameTime ? undefined : () => { video.currentTime = target })
  throwIfProcessingAborted(signal)
}
