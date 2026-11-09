import { WorkerClient } from '../worker-client'
import type { ProcessorContext } from '../types'
import { METADATA_LIMITS, MetadataError, type InspectionResult, type RemovalResult } from './types'

export interface MetadataJob { kind: 'inspect' | 'remove', file: File }

/** One short-lived worker per operation. Abort terminates parsers even during synchronous work. */
export class DocumentMetadataTask {
  private client?: WorkerClient<MetadataJob, InspectionResult | RemovalResult>

  dispose(): void {
    this.client?.dispose()
    this.client = undefined
  }

  async run(job: MetadataJob, context: ProcessorContext = {}): Promise<InspectionResult | RemovalResult> {
    this.dispose()
    const client = new WorkerClient<MetadataJob, InspectionResult | RemovalResult>(
      new Worker(new URL('./metadata.worker.ts', import.meta.url), { type: 'module' }),
    )
    this.client = client
    let timedOut = false
    const stop = () => client.dispose()
    const timer = setTimeout(() => { timedOut = true; stop() }, METADATA_LIMITS.taskMilliseconds)
    context.signal?.addEventListener('abort', stop, { once: true })
    try { return await client.run(job, context) }
    catch (cause) {
      if (timedOut) throw new MetadataError('timeout')
      if (context.signal?.aborted) throw new MetadataError('cancelled')
      throw cause
    }
    finally {
      clearTimeout(timer)
      context.signal?.removeEventListener('abort', stop)
      client.dispose()
      if (this.client === client) this.client = undefined
    }
  }
}
