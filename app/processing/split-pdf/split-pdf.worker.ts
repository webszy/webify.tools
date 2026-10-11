import { ProcessingError } from '../errors'
import type { ProcessingProgress } from '../types'
import { serializeProcessingError } from '../worker-protocol'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { splitPdfBytes } from './split'
import type { SplitWorkerPart, SplitWorkerPayload } from './types'

interface SplitJob {
  cancelled: boolean
  report: (progress: ProcessingProgress) => void
}

const jobs = new Map<string, SplitJob>()

self.addEventListener('message', (event: MessageEvent<WorkerRequest<SplitWorkerPayload>>) => {
  const request = event.data
  if (request.type === 'cancel') {
    const job = jobs.get(request.jobId)
    if (job) job.cancelled = true
    return
  }
  const job: SplitJob = {
    cancelled: false,
    report: (progress) => {
      if (!job.cancelled) self.postMessage({ type: 'progress', jobId: request.jobId, progress } satisfies WorkerResponse)
    },
  }
  jobs.set(request.jobId, job)
  void run(request, job)
})

async function run(request: WorkerRequest<SplitWorkerPayload> & { type: 'process' }, job: SplitJob) {
  let response: WorkerResponse<SplitWorkerPart[]> | undefined
  try {
    const parts = await splitPdfBytes(new Uint8Array(request.payload.bytes), request.payload.groups, {
      isCancelled: () => job.cancelled,
      onProgress: job.report,
    })
    if (!job.cancelled) response = { type: 'result', jobId: request.jobId, result: parts }
  }
  catch (cause) {
    if (import.meta.dev && !(cause instanceof ProcessingError && cause.code === 'cancelled')) console.error('Split PDF Worker failed', cause)
    if (!job.cancelled && !(cause instanceof ProcessingError && cause.code === 'cancelled')) {
      const error = cause instanceof ProcessingError ? cause : new ProcessingError('processing-failed', 'Unable to split this PDF.', { cause })
      response = { type: 'error', jobId: request.jobId, error: serializeProcessingError(error, import.meta.dev) }
    }
  }
  finally {
    jobs.delete(request.jobId)
  }
  if (response && !job.cancelled) self.postMessage(response)
}
