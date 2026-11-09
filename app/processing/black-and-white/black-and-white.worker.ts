/// <reference lib="webworker" />
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { serializeProcessingError } from '../worker-protocol'
import type { BlackAndWhiteInput, BlackAndWhiteResult } from './image'
import { renderBlackAndWhite } from './render'

const scope = self as unknown as DedicatedWorkerGlobalScope
scope.addEventListener('message', async (event: MessageEvent<WorkerRequest<BlackAndWhiteInput>>) => {
  const request = event.data
  if (request.type !== 'process') return
  try {
    const result = await renderBlackAndWhite(request.payload, true)
    scope.postMessage({ type: 'result', jobId: request.jobId, result } satisfies WorkerResponse<BlackAndWhiteResult>)
  }
  catch (cause) {
    scope.postMessage({ type: 'error', jobId: request.jobId, error: serializeProcessingError(cause) } satisfies WorkerResponse)
  }
})
