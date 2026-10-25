import { ProcessingError } from '../errors'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { serializeProcessingError } from '../worker-protocol'
import type { SvgOptimizeInput } from './processor'
import { optimizeSvgMarkup } from './svgo'

const worker = self as unknown as DedicatedWorkerGlobalScope
worker.addEventListener('message', (event: MessageEvent<WorkerRequest<SvgOptimizeInput>>) => {
  const message = event.data
  // Synchronous SVGO is cancelled by terminating its owning Worker.
  if (message.type !== 'process') return
  try {
    const result = optimizeSvgMarkup(message.payload.markup, message.payload.options)
    worker.postMessage({ type: 'result', jobId: message.jobId, result } satisfies WorkerResponse<string>)
  }
  catch (cause) {
    worker.postMessage({
      type: 'error', jobId: message.jobId,
      error: serializeProcessingError(new ProcessingError('processing-failed', 'Unable to optimize this SVG.', { cause })),
    } satisfies WorkerResponse<string>)
  }
})
