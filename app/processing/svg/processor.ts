import { ProcessingError, throwIfProcessingAborted } from '../errors'
import type { Processor, ProcessorContext } from '../types'
import { WorkerClient } from '../worker-client'
import { assertSvgByteSize, utf8Bytes, type SvgOptimizeOptions } from './measure'
import type { SvgWindow } from './optimize'

export interface SvgOptimizeInput {
  /** Validated and sanitized SVG, safe for an image-context preview. */
  markup: string
  options: SvgOptimizeOptions
}

export class SvgOptimizeProcessor implements Processor<SvgOptimizeInput, string> {
  private client?: WorkerClient<SvgOptimizeInput, string>

  constructor(
    private readonly createWorker = () => new Worker(new URL('./svg-optimize.worker.ts', import.meta.url), { type: 'module' }),
    private readonly readWindow = () => window as unknown as SvgWindow,
  ) {}

  async process(input: SvgOptimizeInput, context: ProcessorContext = {}): Promise<string> {
    const { signal } = context
    throwIfProcessingAborted(signal)
    assertSvgByteSize(utf8Bytes(input.markup))
    this.client ??= new WorkerClient(this.createWorker())
    const client = this.client
    const abort = () => { if (this.client === client) this.dispose() }
    signal?.addEventListener('abort', abort, { once: true })
    try {
      const code = await client.run(input, { signal })
      throwIfProcessingAborted(signal)
      const { finalizeOptimizedSvg } = await import('./optimize')
      throwIfProcessingAborted(signal)
      const checked = finalizeOptimizedSvg(code, this.readWindow())
      throwIfProcessingAborted(signal)
      return checked
    }
    catch (cause) {
      if (this.client === client) this.dispose()
      throwIfProcessingAborted(signal)
      if (cause instanceof ProcessingError) throw cause
      throw new ProcessingError('processing-failed', 'Unable to optimize this SVG.', { cause })
    }
    finally {
      signal?.removeEventListener('abort', abort)
    }
  }

  dispose(): void {
    this.client?.dispose()
    this.client = undefined
  }
}
