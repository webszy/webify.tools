import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { splitPageLabel, splitPdfFilename } from '../pdf/names'
import type { Processor, ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { assertPageGroups } from './ranges'
import type { SplitPdfInput, SplitPdfResult, SplitWorkerPart, SplitWorkerPayload } from './types'

export class SplitPdfProcessor implements Processor<SplitPdfInput, SplitPdfResult> {
  private client?: WorkerClient<SplitWorkerPayload, SplitWorkerPart[]>

  private worker(): WorkerClient<SplitWorkerPayload, SplitWorkerPart[]> {
    if (!this.client) {
      if (typeof Worker === 'undefined') throw new ProcessingError('worker-error', 'PDF processing isn’t supported by this browser.')
      this.client = new WorkerClient(new Worker(new URL('./split-pdf.worker.ts', import.meta.url), { type: 'module' }))
    }
    return this.client
  }

  async process(input: SplitPdfInput, context: ProcessorContext = {}): Promise<SplitPdfResult> {
    const { signal } = context
    throwIfProcessingAborted(signal)
    assertPageGroups(input.groups, input.pageCount)
    const groups = input.groups.map(group => [...group])
    const onAbort = () => this.dispose()
    signal?.addEventListener('abort', onAbort, { once: true })
    let client: WorkerClient<SplitWorkerPayload, SplitWorkerPart[]> | undefined
    try {
      const bytes = await input.file.arrayBuffer()
      throwIfProcessingAborted(signal)
      client = this.worker()
      const parts = await client.run({ bytes, groups }, { ...context, transfer: [bytes] })
      throwIfProcessingAborted(signal)
      if (!Array.isArray(parts) || parts.length !== groups.length) throw new ProcessingError('worker-error', 'Unexpected split response.')
      return {
        files: parts.map((part) => {
          if (!part.bytes?.byteLength || !Array.isArray(part.pages) || part.pages.length < 1) {
            throw new ProcessingError('worker-error', 'Unexpected split response.')
          }
          return {
            name: splitPdfFilename(input.file.name, part.pages),
            pageLabel: splitPageLabel(part.pages),
            pageCount: part.pages.length,
            bytes: part.bytes,
          }
        }),
      }
    }
    catch (cause) {
      throwIfProcessingAborted(signal)
      if (cause instanceof ProcessingError && cause.code === 'worker-error' && this.client === client) this.dispose()
      if (cause instanceof ProcessingError) throw cause
      throw new ProcessingError('processing-failed', 'Unable to split this PDF.', { cause })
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
