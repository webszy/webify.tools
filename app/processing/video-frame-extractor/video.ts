import { seekVideoFrame } from '../video-frames/seek'

/**
 * Video Frame Extractor entry points. The metadata and seek primitives now live
 * in `processing/video-frames` so other video tools can share them; these
 * re-exports keep the existing tool imports stable.
 */
export { openVideo, readVideoMetadata } from '../video-frames/open'

export async function seekVideo(video: HTMLVideoElement, timestamp: number, signal?: AbortSignal): Promise<void> {
  await seekVideoFrame(video, timestamp, { signal })
}
