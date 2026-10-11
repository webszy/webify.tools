import { ProcessingError } from '../errors'
import type { ProcessingProgress } from '../types'
import { serializeProcessingError } from '../worker-protocol'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { toRedactionError } from './messages'
import { assertExportDimensions, paintRedactedImage } from './render'
import type { ScreenshotRedactionWorkerPayload, ScreenshotRedactionWorkerResult } from './types'
import { OUTPUT_QUALITY } from './types'

interface RedactionJob {
  cancelled: boolean
  report: (progress: ProcessingProgress) => void
}

const jobs = new Map<string, RedactionJob>()

function checkCancelled(job: RedactionJob): void {
  if (job.cancelled) throw new ProcessingError('cancelled', 'Processing cancelled')
}

async function redact(payload: ScreenshotRedactionWorkerPayload, job: RedactionJob): Promise<ScreenshotRedactionWorkerResult> {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
    throw new ProcessingError('worker-error', 'OffscreenCanvas export is unavailable.')
  }
  let bitmap: ImageBitmap | undefined
  let canvas: OffscreenCanvas | undefined
  try {
    checkCancelled(job)
    job.report({ value: 0.15, stage: 'preparing', message: 'Preparing image…' })
    try {
      bitmap = await createImageBitmap(payload.file, { imageOrientation: 'from-image' })
    }
    catch (cause) {
      const mapped = toRedactionError(cause)
      if (/too large/i.test(mapped.message)) throw mapped
      throw new ProcessingError('invalid-input', 'Unable to read this image.', { cause })
    }
    checkCancelled(job)
    if (!bitmap.width || !bitmap.height) throw new ProcessingError('invalid-input', 'Unable to read this image.')
    assertExportDimensions(bitmap.width, bitmap.height)
    canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context || typeof canvas.convertToBlob !== 'function') {
      throw new ProcessingError('worker-error', 'OffscreenCanvas export is unavailable.')
    }
    job.report({ value: 0.45, stage: 'redacting', message: 'Applying redactions…' })
    paintRedactedImage(context, bitmap, bitmap.width, bitmap.height, payload.regions, bitmap.width, bitmap.height)
    checkCancelled(job)
    job.report({ value: 0.8, stage: 'encoding', message: 'Encoding image…' })
    const blob = await canvas.convertToBlob(payload.mimeType === 'image/png'
      ? { type: payload.mimeType }
      : { type: payload.mimeType, quality: OUTPUT_QUALITY })
    checkCancelled(job)
    if (!blob.size || blob.type !== payload.mimeType) throw new ProcessingError('processing-failed', 'Unable to export this image.')
    // Canvas encoding writes pixels only. EXIF, GPS, XMP, and IPTC are not copied.
    return { kind: 'redacted', result: { blob, width: bitmap.width, height: bitmap.height, mimeType: payload.mimeType } }
  }
  finally {
    bitmap?.close()
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest<ScreenshotRedactionWorkerPayload>>) => {
  const request = event.data
  if (request.type === 'cancel') {
    const job = jobs.get(request.jobId)
    if (job) job.cancelled = true
    return
  }
  const job: RedactionJob = {
    cancelled: false,
    report: (progress) => {
      if (!job.cancelled) self.postMessage({ type: 'progress', jobId: request.jobId, progress } satisfies WorkerResponse)
    },
  }
  jobs.set(request.jobId, job)
  let response: WorkerResponse<ScreenshotRedactionWorkerResult>
  try {
    const result = await redact(request.payload, job)
    checkCancelled(job)
    job.report({ value: 1, stage: 'done', message: 'Done' })
    response = { type: 'result', jobId: request.jobId, result }
  }
  catch (cause) {
    const error = cause instanceof ProcessingError && (cause.code === 'worker-error' || cause.code === 'cancelled')
      ? cause
      : toRedactionError(cause)
    if (import.meta.dev && error.code !== 'cancelled') console.error('Screenshot redaction Worker failed', cause)
    response = { type: 'error', jobId: request.jobId, error: serializeProcessingError(error, import.meta.dev) }
  }
  finally {
    jobs.delete(request.jobId)
  }
  if (!job.cancelled) self.postMessage(response)
})
