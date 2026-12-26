import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { Processor, ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import type { MergePdfInput, MergePdfResult, MergeWorkerPayload, MergeWorkerResult } from './types'
import { minimumMergeFiles } from './constraints'

export class MergePdfProcessor implements Processor<MergePdfInput, MergePdfResult> {
  private client?: WorkerClient<MergeWorkerPayload, MergeWorkerResult>

  private worker(): WorkerClient<MergeWorkerPayload, MergeWorkerResult> {
    if (!this.client) {
      if (typeof Worker === 'undefined') throw new ProcessingError('worker-error', 'PDF processing isn’t supported by this browser.')
      this.client = new WorkerClient(new Worker(new URL('./merge-pdf.worker.ts', import.meta.url), { type: 'module' }))
    }
    return this.client
  }

  async process(input: MergePdfInput, context: ProcessorContext = {}): Promise<MergePdfResult> {
    const { signal } = context
    throwIfProcessingAborted(signal)
    if (input.files.length < minimumMergeFiles) throw new ProcessingError('invalid-input', 'Add at least one more PDF.')
    // pdf-lib cannot stop inside a page copy. Terminating the Worker ends the current job.
    const onAbort = () => this.dispose()
    signal?.addEventListener('abort', onAbort, { once: true })
    let client: WorkerClient<MergeWorkerPayload, MergeWorkerResult> | undefined
    try {
      const sources = await Promise.all(input.files.map(file => file.arrayBuffer()))
      throwIfProcessingAborted(signal)
      client = this.worker()
      const result = await client.run({ sources }, { ...context, transfer: sources })
      throwIfProcessingAborted(signal)
      if (!result.bytes?.byteLength || !result.pageCount) throw new ProcessingError('worker-error', 'Unexpected merge response.')
      return result
    }
    catch (cause) {
      throwIfProcessingAborted(signal)
      if (cause instanceof ProcessingError && cause.code === 'worker-error' && this.client === client) this.dispose()
      if (cause instanceof ProcessingError) throw cause
      throw new ProcessingError('processing-failed', 'Unable to merge these PDFs.', { cause })
    }
    finally {
      signal?.removeEventListener('abort', onAbort)
    }
  }

  dispose(): void {
    this.client?.dispose()
    this.client = undefined
  }
}
