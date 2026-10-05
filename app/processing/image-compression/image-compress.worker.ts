import { ProcessingError } from '../errors'
import type { ProcessingProgress } from '../types'
import { serializeProcessingError } from '../worker-protocol'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { imageCompressionError, inspectPng } from './image'
import type { ImageCompressionResult, ImageCompressionWorkerPayload, ImageCompressionWorkerResult, LossyImageMimeType } from './types'

interface CompressionJob {
  cancelled: boolean
  report: (progress: ProcessingProgress) => void
}

const jobs = new Map<string, CompressionJob>()

function checkCancelled(job: CompressionJob) {
  if (job.cancelled) throw new ProcessingError('cancelled', 'Processing cancelled')
}

async function supportsEncoding(mimeType: LossyImageMimeType): Promise<boolean> {
  if (typeof OffscreenCanvas === 'undefined' || typeof OffscreenCanvasRenderingContext2D === 'undefined' || typeof createImageBitmap !== 'function') return false
  const canvas = new OffscreenCanvas(1, 1)
  try {
    if (!canvas.getContext('2d') || typeof canvas.convertToBlob !== 'function') return false
    const blob = await canvas.convertToBlob({ type: mimeType, quality: 0.82 })
    return blob.size > 0 && blob.type === mimeType
  }
  catch { return false }
  finally { canvas.width = 0; canvas.height = 0 }
}

async function compressLossy(payload: Extract<ImageCompressionWorkerPayload, { kind: 'compress' }>, job: CompressionJob): Promise<ImageCompressionResult> {
  let bitmap: ImageBitmap | undefined
  let canvas: OffscreenCanvas | undefined
  try {
    checkCancelled(job)
    job.report({ value: 0.1, stage: 'preparing', message: 'Preparing image…' })
    try { bitmap = await createImageBitmap(payload.file) }
    catch (cause) { throw imageCompressionError(cause, 'Unable to read this image.') }
    checkCancelled(job)
    const { width, height } = bitmap
    if (!width || !height) throw new ProcessingError('invalid-input', 'Unable to read this image.')
    canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
    context.drawImage(bitmap, 0, 0)
    job.report({ value: 0.7, stage: 'compressing', message: 'Compressing image…' })
    const blob = await canvas.convertToBlob({ type: payload.mimeType, quality: payload.quality })
    checkCancelled(job)
    if (blob.type !== payload.mimeType) {
      throw new ProcessingError('unsupported-format', payload.mimeType === 'image/webp'
        ? 'WebP compression isn’t supported by this browser.' : 'JPEG compression isn’t supported by this browser.')
    }
    if (!blob.size) throw new ProcessingError('processing-failed', 'Unable to compress this image.')
    return { blob, originalSize: payload.file.size, compressedSize: blob.size, width, height, mimeType: payload.mimeType }
  }
  finally {
    bitmap?.close()
    if (canvas) { canvas.width = 0; canvas.height = 0 }
  }
}

async function compressPng(payload: Extract<ImageCompressionWorkerPayload, { kind: 'png' }>, job: CompressionJob): Promise<ImageCompressionResult> {
  checkCancelled(job)
  job.report({ value: 0.1, stage: 'reading', message: 'Reading PNG…' })
  const bytes = new Uint8Array(payload.bytes)
  const original = inspectPng(bytes)
  if (original.animated) throw new ProcessingError('unsupported-format', 'Animated PNG isn’t supported yet.')
  job.report({ value: 0.3, stage: 'preparing', message: 'Preparing PNG optimizer…' })
  // Neither the PNG glue code nor its WASM asset is loaded for JPEG / WebP.
  const optimizer = await import('./png/optimizer')
  const codec = await optimizer.preparePngOptimizer()
  checkCancelled(job)
  job.report({ value: 0.7, stage: 'optimizing', message: 'Optimizing PNG…' })
  const optimized = optimizer.optimizePngBytes(codec, bytes)
  checkCancelled(job)
  const output = inspectPng(optimized)
  if (output.animated || output.width !== original.width || output.height !== original.height) {
    throw new ProcessingError('processing-failed', 'Unable to compress this PNG.')
  }
  // Copy out of WASM-owned memory before constructing the immutable Blob.
  const blob = new Blob([new Uint8Array(optimized)], { type: 'image/png' })
  return { blob, originalSize: payload.originalSize, compressedSize: blob.size, width: original.width, height: original.height, mimeType: 'image/png' }
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest<ImageCompressionWorkerPayload>>) => {
  const request = event.data
  if (request.type === 'cancel') {
    const job = jobs.get(request.jobId)
    if (job) job.cancelled = true
    return
  }
  const job: CompressionJob = {
    cancelled: false,
    report: (progress) => {
      if (!job.cancelled) self.postMessage({ type: 'progress', jobId: request.jobId, progress } satisfies WorkerResponse)
    },
  }
  jobs.set(request.jobId, job)
  let response: WorkerResponse<ImageCompressionWorkerResult>
  try {
    const payload = request.payload
    const result: ImageCompressionWorkerResult = payload.kind === 'support'
      ? { kind: 'support', supported: await supportsEncoding(payload.mimeType) }
      : { kind: 'compressed', result: payload.kind === 'png' ? await compressPng(payload, job) : await compressLossy(payload, job) }
    checkCancelled(job)
    if (result.kind === 'compressed') job.report({ value: 1, stage: 'done', message: 'Done' })
    response = { type: 'result', jobId: request.jobId, result }
  }
  catch (cause) {
    if (import.meta.dev && !(cause instanceof ProcessingError && cause.code === 'cancelled')) console.error('Image compression Worker failed', cause)
    response = {
      type: 'error', jobId: request.jobId,
      error: serializeProcessingError(imageCompressionError(cause, request.payload.kind === 'png' ? 'Unable to compress this PNG.' : 'Unable to compress this image.'), import.meta.dev),
    }
  }
  finally { jobs.delete(request.jobId) }
  if (!job.cancelled) self.postMessage(response)
})
