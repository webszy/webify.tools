import { serializeProcessingError } from '../worker-protocol'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { imageCompressionError } from '../image-compression/image'

export interface DecodedHeic { width: number, height: number, data: Uint8ClampedArray<ArrayBuffer> }

self.addEventListener('message', async (event: MessageEvent<WorkerRequest<ArrayBuffer>>) => {
  const request = event.data
  if (request.type !== 'process') return
  try {
    const { default: decode } = await import('heic-decode')
    const image = await decode({ buffer: new Uint8Array(request.payload) })
    const result: DecodedHeic = { ...image, data: new Uint8ClampedArray(image.data) }
    self.postMessage({ type: 'result', jobId: request.jobId, result } satisfies WorkerResponse<DecodedHeic>, { transfer: [result.data.buffer] })
  }
  catch (cause) {
    self.postMessage({ type: 'error', jobId: request.jobId, error: serializeProcessingError(imageCompressionError(cause, 'Unable to decode this HEIC image.')) } satisfies WorkerResponse)
  }
})
