import { ProcessingError } from '../errors'
import { serializeProcessingError } from '../worker-protocol'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import type { FrameWorkerPayload, FrameWorkerResult } from './types'

const jobs = new Map<string, { cancelled: boolean }>()

async function supportsEncoding(): Promise<boolean> {
  if (typeof OffscreenCanvas === 'undefined') return false
  const canvas = new OffscreenCanvas(1, 1)
  try {
    if (!canvas.getContext('2d') || typeof canvas.convertToBlob !== 'function') return false
    return (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).type === 'image/jpeg'
  }
  catch { return false }
  finally { canvas.width = 0; canvas.height = 0 }
}

async function processFrame(payload: FrameWorkerPayload, job: { cancelled: boolean }): Promise<FrameWorkerResult> {
  if (payload.kind === 'support') return { kind: 'support', supported: await supportsEncoding() }
  const { bitmap, index, timestamp } = payload
  let canvas: OffscreenCanvas | undefined
  try {
    if (job.cancelled) throw new ProcessingError('cancelled')
    const { width, height } = bitmap
    canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new ProcessingError('processing-failed', 'Unable to prepare this frame.')
    context.drawImage(bitmap, 0, 0)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
    if (job.cancelled) throw new ProcessingError('cancelled')
    if (!blob.size || blob.type !== 'image/jpeg') throw new ProcessingError('processing-failed', 'Unable to save this frame.')
    return { kind: 'frame', frame: { index, timestamp, blob, width, height } }
  }
  finally {
    bitmap.close()
    if (canvas) { canvas.width = 0; canvas.height = 0 }
  }
}

self.addEventListener('message', async (event: MessageEvent<WorkerRequest<FrameWorkerPayload>>) => {
  const request = event.data
  if (request.type === 'cancel') {
    const job = jobs.get(request.jobId)
    if (job) job.cancelled = true
    return
  }
  const job = { cancelled: false }
  jobs.set(request.jobId, job)
  let response: WorkerResponse<FrameWorkerResult>
  try {
    const result = await processFrame(request.payload, job)
    response = { type: 'result', jobId: request.jobId, result }
  }
  catch (error) {
    response = {
      type: 'error', jobId: request.jobId,
      error: serializeProcessingError(error instanceof ProcessingError ? error : new ProcessingError('processing-failed', 'Unable to save this frame.', { cause: error })),
    }
  }
  finally { jobs.delete(request.jobId) }
  if (!job.cancelled) self.postMessage(response)
})
