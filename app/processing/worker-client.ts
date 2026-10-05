import type { ProcessorContext, ProcessingProgress } from './types'
import type { WorkerRequest, WorkerResponse } from './worker-protocol'
import { ProcessingError, throwIfProcessingAborted } from './errors'
import { clampProgress } from './types'
import { deserializeProcessingError } from './worker-protocol'

export interface WorkerRunOptions extends ProcessorContext {
  /** Transferred objects leave the caller's ownership, even if the job is cancelled. */
  transfer?: Transferable[]
}

interface PendingJob<TResult> {
  resolve: (result: TResult) => void
  reject: (error: ProcessingError) => void
  onProgress?: (progress: ProcessingProgress) => void
  cleanup: () => void
}

let nextJobId = 0

/**
 * Browser-side transport for one dedicated Worker, owned by this client.
 * Importing is SSR-safe; create the Worker and client only on the client side.
 * Calls are posted immediately. The Worker decides how to perform the work.
 */
export class WorkerClient<TPayload = unknown, TResult = unknown> {
  private readonly pending = new Map<string, PendingJob<TResult>>()
  private closedError?: ProcessingError

  constructor(private readonly worker: Worker) {
    worker.addEventListener('message', this.onMessage)
    worker.addEventListener('error', this.onWorkerError)
    worker.addEventListener('messageerror', this.onMessageError)
  }

  async run(payload: TPayload, options: WorkerRunOptions = {}): Promise<TResult> {
    if (this.closedError) throw this.closedError
    throwIfProcessingAborted(options.signal)
    const jobId = globalThis.crypto?.randomUUID?.() ?? `job-${++nextJobId}`

    return new Promise<TResult>((resolve, reject) => {
      const { signal, onProgress } = options
      const onAbort = () => {
        if (!this.pending.has(jobId)) return
        try {
          this.worker.postMessage({ type: 'cancel', jobId } satisfies WorkerRequest)
        }
        catch {
          // Cancellation still settles locally when the Worker cannot receive it.
        }
        finally {
          this.finish(jobId, job => job.reject(new ProcessingError(
            'cancelled', 'Processing cancelled', { cause: signal?.reason },
          )))
        }
      }

      this.pending.set(jobId, {
        resolve,
        reject,
        onProgress,
        cleanup: () => signal?.removeEventListener('abort', onAbort),
      })
      signal?.addEventListener('abort', onAbort, { once: true })
      try {
        this.worker.postMessage(
          { type: 'process', jobId, payload } satisfies WorkerRequest<TPayload>,
          options.transfer ?? [],
        )
      }
      catch (cause) {
        this.finish(jobId, job => job.reject(new ProcessingError(
          'worker-error', 'Failed to send processing request', { cause },
        )))
      }
    })
  }

  dispose(): void {
    this.close(new ProcessingError('cancelled', 'Worker client disposed'))
  }

  private readonly onMessage = (event: MessageEvent<WorkerResponse<TResult>>) => {
    const message = event.data
    const job = this.pending.get(message.jobId)
    if (!job) return // Includes late responses to cancelled or completed jobs.

    switch (message.type) {
      case 'progress':
        job.onProgress?.({ ...message.progress, value: clampProgress(message.progress.value) })
        break
      case 'result':
        this.finish(message.jobId, pending => pending.resolve(message.result))
        break
      case 'error':
        this.finish(message.jobId, pending => pending.reject(deserializeProcessingError(message.error)))
        break
    }
  }

  private readonly onWorkerError = (event: ErrorEvent) => {
    this.close(new ProcessingError('worker-error', event.message || 'Worker failed', { cause: event.error }))
  }

  private readonly onMessageError = () => {
    this.close(new ProcessingError('worker-error', 'Failed to deserialize Worker message'))
  }

  private finish(jobId: string, settle: (job: PendingJob<TResult>) => void): void {
    const job = this.pending.get(jobId)
    if (!job) return
    this.pending.delete(jobId)
    job.cleanup()
    settle(job)
  }

  private close(error: ProcessingError): void {
    if (this.closedError) return
    this.closedError = error
    this.worker.removeEventListener('message', this.onMessage)
    this.worker.removeEventListener('error', this.onWorkerError)
    this.worker.removeEventListener('messageerror', this.onMessageError)
    this.worker.terminate()
    for (const jobId of this.pending.keys()) {
      this.finish(jobId, job => job.reject(error))
    }
  }
}
