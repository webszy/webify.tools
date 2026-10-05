import type { Processor, ProcessorContext } from '../types'
import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { WorkerClient } from '../worker-client'
import { generateFrameTimestamps } from './timestamps'
import { openVideo, seekVideo } from './video'
import type { ExtractedVideoFrame, FrameWorkerPayload, FrameWorkerResult, VideoFrameExtractorInput, VideoFrameExtractorResult } from './types'

function encodeOnMainThread(video: HTMLVideoElement, signal?: AbortSignal): Promise<Blob> {
  throwIfProcessingAborted(signal)
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  return new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); canvas.width = 0; canvas.height = 0 }
    const abort = () => { cleanup(); reject(new ProcessingError('cancelled', 'Processing cancelled')) }
    const timer = setTimeout(() => { cleanup(); reject(new ProcessingError('processing-failed', 'Unable to save this frame.')) }, 30000)
    signal?.addEventListener('abort', abort, { once: true })
    try {
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Canvas 2D is unavailable')
      context.drawImage(video, 0, 0)
      canvas.toBlob(blob => {
        cleanup()
        if (signal?.aborted) reject(new ProcessingError('cancelled', 'Processing cancelled'))
        else if (blob?.size && blob.type === 'image/jpeg') resolve(blob)
        else reject(new ProcessingError('processing-failed', 'Unable to save this frame.'))
      }, 'image/jpeg', 0.92)
    }
    catch (cause) { cleanup(); reject(new ProcessingError('processing-failed', 'Unable to extract frames from this video.', { cause })) }
  })
}

async function createEncoder(signal?: AbortSignal): Promise<WorkerClient<FrameWorkerPayload, FrameWorkerResult> | undefined> {
  throwIfProcessingAborted(signal)
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') return
  let client: WorkerClient<FrameWorkerPayload, FrameWorkerResult> | undefined
  try {
    client = new WorkerClient(new Worker(new URL('./video-frame.worker.ts', import.meta.url), { type: 'module' }))
    // Probe in the actual worker: main-thread support doesn't imply worker support.
    const support = await client.run({ kind: 'support' }, { signal })
    throwIfProcessingAborted(signal)
    if (support.kind === 'support' && support.supported) return client
  }
  catch { throwIfProcessingAborted(signal) }
  finally {
    // Successful clients are returned above and remain owned by this session.
    if (signal?.aborted) client?.dispose()
  }
  client?.dispose()
}

export class VideoFrameExtractorProcessor implements Processor<VideoFrameExtractorInput, VideoFrameExtractorResult> {
  async process(input: VideoFrameExtractorInput, context: ProcessorContext = {}): Promise<VideoFrameExtractorResult> {
    const { signal, onProgress } = context
    throwIfProcessingAborted(signal)
    const source = await openVideo(input.file, signal)
    let client: WorkerClient<FrameWorkerPayload, FrameWorkerResult> | undefined
    try {
      const timestamps = generateFrameTimestamps(source.metadata.duration, input)
      onProgress?.({ value: 0, stage: 'extracting', message: `Extracting frame 0 of ${timestamps.length}` })
      client = await createEncoder(signal)
      const frames: ExtractedVideoFrame[] = []
      for (const [index, timestamp] of timestamps.entries()) {
        throwIfProcessingAborted(signal)
        await seekVideo(source.video, timestamp, signal)
        let frame: ExtractedVideoFrame
        if (client) {
          const bitmap = await createImageBitmap(source.video)
          try {
            throwIfProcessingAborted(signal)
            const result = await client.run({ kind: 'encode', bitmap, index, timestamp }, { signal, transfer: [bitmap] })
            if (result.kind !== 'frame') throw new ProcessingError('worker-error', 'Unexpected frame response')
            frame = result.frame
          }
          finally {
            // Successful transfer detaches the bitmap (width becomes zero). If
            // capture was cancelled or postMessage failed, we still own it.
            if (bitmap.width > 0) bitmap.close()
          }
        }
        else {
          const blob = await encodeOnMainThread(source.video, signal)
          frame = { index, timestamp, blob, width: source.metadata.videoWidth, height: source.metadata.videoHeight }
        }
        throwIfProcessingAborted(signal)
        frames.push(frame)
        onProgress?.({ value: frames.length / timestamps.length, stage: 'extracting', message: `Extracting frame ${frames.length} of ${timestamps.length}` })
      }
      throwIfProcessingAborted(signal)
      return { ...source.metadata, frames }
    }
    catch (cause) {
      throwIfProcessingAborted(signal)
      if (cause instanceof ProcessingError) throw cause
      throw new ProcessingError('processing-failed', 'Unable to extract frames from this video.', { cause })
    }
    finally { client?.dispose(); source.dispose() }
  }
}
