import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { WorkerClient } from '../worker-client'
import type { ProcessorContext } from '../types'
import { checkPngdeerFile } from './validation'

export interface PngdeerPayload { bytes: ArrayBuffer }
export interface PngdeerResult { blob: Blob, width: number, height: number, originalSize: number, keptOriginal: boolean, mimeType: 'image/png' | 'image/jpeg' }

/** A fresh single-thread Worker per encode; terminating also releases the WASM heap. */
export class PngdeerProcessor {
  private client?: WorkerClient<PngdeerPayload, PngdeerResult>

  async process(file: File, context: ProcessorContext = {}): Promise<PngdeerResult> {
    const { signal } = context
    await checkPngdeerFile(file, signal)
    const bytes = await file.arrayBuffer()
    throwIfProcessingAborted(signal)
    this.dispose()
    const client = new WorkerClient<PngdeerPayload, PngdeerResult>(new Worker(new URL('./pngdeer.worker.ts', import.meta.url), { type: 'module' }))
    this.client = client
    const abort = () => client.dispose()
    signal?.addEventListener('abort', abort, { once: true })
    // Bound a hung initialization or encode; no synthetic progress percentages.
    const timer = setTimeout(() => client.dispose(), 180_000)
    try { return await client.run({ bytes }, { ...context, transfer: [bytes] }) }
    catch (cause) {
      if (signal?.aborted) throw new ProcessingError('cancelled', 'cancelled')
      if (cause instanceof ProcessingError && ['invalid', 'tooLarge', 'unsupportedJpeg', 'init', 'memory', 'failed'].includes(cause.message)) throw cause
      throw new ProcessingError('processing-failed', 'failed')
    }
    finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      client.dispose()
      if (this.client === client) this.client = undefined
    }
  }

  dispose() { this.client?.dispose(); this.client = undefined }
}
