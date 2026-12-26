import { WorkerClient } from '../worker-client'
import type { ProcessorContext } from '../types'
import type { RedactionTask, RedactionResult } from './jobs'
import type { RedactionOptions } from './types'
import type { FileExportResult, FileScanResult } from './file-adapters/types'
import { REDACTION_LIMITS, RedactionError } from './validation'

/** One private worker owns one parsed file; replacement/reset/cancel disposes it. */
export class FileRedactionTask {
  private client?: WorkerClient<RedactionTask, RedactionResult>

  constructor(private readonly createWorker: () => Worker) {}

  dispose() { this.client?.dispose(); this.client = undefined }

  private release(client: WorkerClient<RedactionTask, RedactionResult>) {
    client.dispose()
    if (this.client === client) this.client = undefined
  }

  private async run(payload: RedactionTask, context: ProcessorContext): Promise<RedactionResult> {
    const client = this.client
    if (!client) throw new RedactionError('failed')
    let timedOut = false
    const timeout = setTimeout(() => { timedOut = true; this.release(client) }, REDACTION_LIMITS.taskMilliseconds)
    try { return await client.run(payload, context) }
    catch (cause) { if (timedOut) throw new RedactionError('timeout'); this.release(client); throw cause }
    finally { clearTimeout(timeout) }
  }

  async scan(file: File, options: RedactionOptions, context: ProcessorContext = {}): Promise<FileScanResult> {
    this.dispose()
    this.client = new WorkerClient(this.createWorker())
    const result = await this.run({ kind: 'file-scan', file, options }, context)
    if (result.kind !== 'file-scan') throw new RedactionError('failed')
    return result
  }

  async apply(decisions: Record<string, 'keep' | 'redact'>, options: RedactionOptions, confirmed: boolean, context: ProcessorContext = {}): Promise<FileExportResult> {
    const result = await this.run({ kind: 'file-export', decisions, options, confirmed }, context)
    if (result.kind !== 'file-export') throw new RedactionError('failed')
    return result
  }
}
