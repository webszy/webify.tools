import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { Processor, ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { inspectBlackAndWhiteFile } from './image'
import type { BlackAndWhiteInput, BlackAndWhiteResult } from './image'
import { renderBlackAndWhite } from './render'

export class BlackAndWhiteProcessor implements Processor<BlackAndWhiteInput, BlackAndWhiteResult> {
  private client?: WorkerClient<BlackAndWhiteInput, BlackAndWhiteResult>

  async process(input: BlackAndWhiteInput, context: ProcessorContext = {}) {
    const { signal } = context
    const { mimeType: sourceType } = await inspectBlackAndWhiteFile(input.file, signal)
    throwIfProcessingAborted(signal)
    let client: WorkerClient<BlackAndWhiteInput, BlackAndWhiteResult> | undefined
    const abort = () => client?.dispose()
    // Bound Worker startup, decoding and encoding as well as synchronous work.
    const timer = setTimeout(abort, 45_000)
    signal?.addEventListener('abort', abort, { once: true })
    try {
      if (typeof Worker !== 'undefined') {
        try {
          try { client = new WorkerClient(new Worker(new URL('./black-and-white.worker.ts', import.meta.url), { type: 'module' })) }
          catch (cause) { throw new ProcessingError('worker-error', 'unsupported', { cause }) }
          this.client = client
          return { ...await client.run(input, { signal }), sourceType }
        }
        catch (cause) {
          throwIfProcessingAborted(signal)
          if (!(cause instanceof ProcessingError) || (cause.code !== 'worker-error' && cause.code !== 'unsupported-format')) throw cause
        }
        finally {
          client?.dispose()
          if (this.client === client) this.client = undefined
        }
      }
      return { ...await renderBlackAndWhite(input, false, signal), sourceType }
    }
    finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
  }

  dispose() {
    this.client?.dispose()
    this.client = undefined
  }
}
