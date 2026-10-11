import { ProcessingError } from '../errors'
import type { ProcessingProgress } from '../types'
import { serializeProcessingError } from '../worker-protocol'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { mergePdfBytes } from './merge'
import type { MergeWorkerPayload, MergeWorkerResult } from './types'

interface MergeJob {
  cancelled: boolean
  report: (progress: ProcessingProgress) => void
}

const jobs = new Map<string, MergeJob>()

self.addEventListener('message', (event: MessageEvent<WorkerRequest<MergeWorkerPayload>>) => {
  const request = event.data
  if (request.type === 'cancel') {
    const job = jobs.get(request.jobId)
    if (job) job.cancelled = true
    return
  }
  const job: MergeJob = {
    cancelled: false,
    report: (progress) => {
      if (!job.cancelled) self.postMessage({ type: 'progress', jobId: request.jobId, progress } satisfies WorkerResponse)
    },
  }
  jobs.set(request.jobId, job)
  void run(request, job)
})

async function run(request: WorkerRequest<MergeWorkerPayload> & { type: 'process' }, job: MergeJob) {
  let response: WorkerResponse<MergeWorkerResult> | undefined
  try {
    const result = await mergePdfBytes(request.payload.sources.map(buffer => new Uint8Array(buffer)), {
      isCancelled: () => job.cancelled,
      onProgress: job.report,
    })
    if (!job.cancelled) response = { type: 'result', jobId: request.jobId, result }
  }
  catch (cause) {
    if (import.meta.dev && !(cause instanceof ProcessingError && cause.code === 'cancelled')) console.error('Merge PDF Worker failed', cause)
    if (!job.cancelled && !(cause instanceof ProcessingError && cause.code === 'cancelled')) {
      const error = cause instanceof ProcessingError ? cause : new ProcessingError('processing-failed', 'Unable to merge these PDFs.', { cause })
      response = { type: 'error', jobId: request.jobId, error: serializeProcessingError(error, import.meta.dev) }
    }
  }
  finally {
    jobs.delete(request.jobId)
  }
  if (response && !job.cancelled) self.postMessage(response)
}
