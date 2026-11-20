import { throwIfProcessingAborted } from '../errors'
import { WorkerClient } from '../worker-client'
import { selectedFormat } from './parse'
import {
  errorKeys, ExtractorError, limits,
  type DocumentFormat, type DocumentInfo, type DocumentModel, type ErrorKey, type FieldConfig, type FieldResult,
} from './types'

export type ExtractorJob =
  | { kind: 'open', file: File, format: Exclude<DocumentFormat, 'pdf'> }
  | { kind: 'pdf', document: Extract<DocumentModel, { format: 'pdf' }> }
  | { kind: 'match', fields: FieldConfig[] }

export type ExtractorResponse =
  | { kind: 'opened', info: DocumentInfo }
  | { kind: 'matched', fields: FieldResult[] }

export function publicError(cause: unknown): ErrorKey {
  if (cause instanceof Error) {
    const known = errorKeys.find(key => key === cause.message)
    if (known) return known
  }
  return 'failed'
}

export class FieldExtractorTask {
  private readonly client = new WorkerClient<ExtractorJob, ExtractorResponse>(
    new Worker(new URL('./extractor.worker.ts', import.meta.url), { type: 'module' }),
  )

  dispose() {
    this.client.dispose()
  }

  private async withDeadline<T>(signal: AbortSignal, operation: (active: AbortSignal) => Promise<T>): Promise<T> {
    throwIfProcessingAborted(signal)
    const deadline = new AbortController()
    const active = AbortSignal.any([signal, deadline.signal])
    const stop = () => this.dispose()
    active.addEventListener('abort', stop, { once: true })
    const timer = setTimeout(() => deadline.abort(), limits.timeout)
    try {
      return await operation(active)
    }
    catch (cause) {
      if (deadline.signal.aborted) throw new ExtractorError('timeout')
      throw cause
    }
    finally {
      clearTimeout(timer)
      active.removeEventListener('abort', stop)
    }
  }

  async open(file: File, signal: AbortSignal): Promise<DocumentInfo> {
    return await this.withDeadline(signal, async (active) => {
      const format = selectedFormat(file)
      let job: ExtractorJob
      if (format === 'pdf') {
        const { parsePdfDocument } = await import('./pdf')
        const bytes = new Uint8Array(await file.arrayBuffer())
        throwIfProcessingAborted(active)
        job = { kind: 'pdf', document: await parsePdfDocument(bytes, active) }
      }
      else job = { kind: 'open', file, format }
      const response = await this.client.run(job, { signal: active })
      if (response.kind !== 'opened') throw new ExtractorError('failed')
      return response.info
    })
  }

  async match(fields: FieldConfig[], signal: AbortSignal): Promise<FieldResult[]> {
    const response = await this.withDeadline(signal, active => this.client.run({ kind: 'match', fields }, { signal: active }))
    if (response.kind !== 'matched') throw new ExtractorError('failed')
    return response.fields
  }
}
