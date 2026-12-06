import { ProcessingError } from '../errors'
import { imageCompressionError } from '../image-compression/image'
import type { ProcessingProgress } from '../types'
import { serializeProcessingError } from '../worker-protocol'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { compressToTarget, type TargetSizeOutput } from './compress'
import { assertEncodableDimensions } from './dimensions'
import { assertEncodedBlob, lossyEncoderQuality, paintTarget, type EncodeRequest } from './paint'
import { normalizeBackground, type ParsedTargetSize } from './units'
import type { TargetSizeWorkerPayload } from './types'

interface TargetJob {
  cancelled: boolean
  stop: () => void
  report: (progress: ProcessingProgress) => void
}

const jobs = new Map<string, TargetJob>()

function releaseCanvas(canvas: OffscreenCanvas | undefined) {
  if (!canvas) return
  canvas.width = 0
  canvas.height = 0
}

async function encodeBitmap(bitmap: ImageBitmap, request: EncodeRequest, signal: AbortSignal): Promise<Blob> {
  if (signal.aborted) throw new ProcessingError('cancelled', 'Processing cancelled')
  if (typeof OffscreenCanvas === 'undefined' || typeof OffscreenCanvas.prototype.convertToBlob !== 'function') {
    throw new ProcessingError('worker-error', 'Worker canvas encoding unavailable')
  }
  const canvas = new OffscreenCanvas(request.width, request.height)
  try {
    const context = canvas.getContext('2d')
    if (!context) throw new ProcessingError('worker-error', 'Worker 2D context unavailable')
    paintTarget(context, bitmap, request)
    const quality = request.mimeType === 'image/png' || request.quality == null ? undefined : lossyEncoderQuality(request.quality)
    const blob = await canvas.convertToBlob({ type: request.mimeType, quality })
    if (signal.aborted) throw new ProcessingError('cancelled', 'Processing cancelled')
    if (blob.type !== request.mimeType) throw new ProcessingError('worker-error', 'Worker output format unavailable')
    return assertEncodedBlob(blob, request.mimeType)
  }
  finally { releaseCanvas(canvas) }
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest<TargetSizeWorkerPayload>>) => {
  const request = event.data
  if (request.type === 'cancel') {
    const job = jobs.get(request.jobId)
    if (job) {
      job.cancelled = true
      job.stop()
    }
    return
  }
  const local = new AbortController()
  const job: TargetJob = {
    cancelled: false,
    stop: () => local.abort(),
    report: (progress) => {
      if (!job.cancelled) self.postMessage({ type: 'progress', jobId: request.jobId, progress } satisfies WorkerResponse)
    },
  }
  jobs.set(request.jobId, job)
  let bitmap: ImageBitmap | undefined
  let response: WorkerResponse<TargetSizeOutput>
  try {
    const payload = request.payload
    if (job.cancelled) throw new ProcessingError('cancelled', 'Processing cancelled')
    job.report({ value: 0.05, stage: 'preparing' })
    if (typeof createImageBitmap !== 'function') throw new ProcessingError('worker-error', 'Worker image decoding unavailable')
    try { bitmap = await createImageBitmap(payload.file) }
    catch (cause) { throw imageCompressionError(cause, 'Unable to read this image.') }
    if (job.cancelled) throw new ProcessingError('cancelled', 'Processing cancelled')
    const width = bitmap.width
    const height = bitmap.height
    assertEncodableDimensions(width, height)
    const target: ParsedTargetSize = { bytes: payload.targetBytes, amount: payload.targetBytes / 1000, unit: 'kb', token: 'target' }
    const output = await compressToTarget(
      { blob: payload.file, mimeType: payload.mimeType, width, height },
      {
        target,
        outputFormat: payload.outputFormat,
        allowResize: payload.allowResize,
        background: normalizeBackground(payload.background),
      },
      {
        signal: local.signal,
        onProgress: job.report,
        encode: encodeRequest => encodeBitmap(bitmap!, encodeRequest, local.signal),
        optimizePng: async (bytes, pngWidth, pngHeight) => {
          const { optimizeStillPng } = await import('./png-optimize')
          return optimizeStillPng(bytes, pngWidth, pngHeight)
        },
      },
    )
    if (job.cancelled || local.signal.aborted) throw new ProcessingError('cancelled', 'Processing cancelled')
    job.report({ value: 1, stage: 'done' })
    response = { type: 'result', jobId: request.jobId, result: output }
  }
  catch (cause) {
    const png = request.payload.outputFormat === 'image/png' || (request.payload.outputFormat === 'keep' && request.payload.mimeType === 'image/png')
    response = {
      type: 'error',
      jobId: request.jobId,
      error: serializeProcessingError(imageCompressionError(cause, png ? 'Unable to compress this PNG.' : 'Unable to compress this image.'), import.meta.dev),
    }
  }
  finally {
    bitmap?.close()
    jobs.delete(request.jobId)
  }
  if (!job.cancelled) self.postMessage(response)
})
