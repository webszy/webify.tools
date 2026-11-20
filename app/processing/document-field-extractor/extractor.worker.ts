/// <reference lib="webworker" />
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { documentInfo, matchFields } from './match'
import { parseLocalDocument } from './parse'
import { ExtractorError, type DocumentModel } from './types'
import type { ExtractorJob, ExtractorResponse } from './task'

const scope = self as DedicatedWorkerGlobalScope
for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) console[method] = () => {}
let document: DocumentModel | undefined

scope.onmessage = async ({ data }: MessageEvent<WorkerRequest<ExtractorJob>>) => {
  if (data.type !== 'process') return
  const { jobId, payload } = data
  try {
    let result: ExtractorResponse
    if (payload.kind === 'match') {
      if (!document) throw new ExtractorError('invalidFile')
      result = { kind: 'matched', fields: matchFields(document, payload.fields) }
    }
    else {
      document = payload.kind === 'pdf'
        ? payload.document
        : await parseLocalDocument(payload.format, new Uint8Array(await payload.file.arrayBuffer()))
      result = { kind: 'opened', info: documentInfo(document) }
    }
    scope.postMessage({ type: 'result', jobId, result } satisfies WorkerResponse<ExtractorResponse>)
  }
  catch (cause) {
    const message = cause instanceof ExtractorError ? cause.key : 'failed'
    scope.postMessage({ type: 'error', jobId, error: { code: 'processing-failed', message } } satisfies WorkerResponse)
  }
}
