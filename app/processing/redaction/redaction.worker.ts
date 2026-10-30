/// <reference lib="webworker" />
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { processTextTask, type RedactionTask, type RedactionResult } from './jobs'
import { RedactionError } from './validation'
import type { FileDocument } from './file-adapters/types'
import type { RedactionMatch } from './types'

const scope = self as DedicatedWorkerGlobalScope
// Third-party parsers run in this dedicated worker. Never forward their diagnostics,
// which may include attacker-controlled document fragments, to the browser console.
for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) console[method] = () => {}
let document: FileDocument | undefined
let matches: RedactionMatch[] = []
let detectionSignature = ''
scope.onmessage = async ({ data }: MessageEvent<WorkerRequest<RedactionTask>>) => {
  if (data.type !== 'process') return
  const { jobId, payload } = data
  try {
    let result: RedactionResult
    if (payload.kind === 'text') result = processTextTask(payload)
    else if (payload.kind === 'warm') {
      if (payload.files) await Promise.all([import('./file-adapters'), import('./file-adapters/text'), import('./file-adapters/doc'), import('./file-adapters/docx'), import('./file-adapters/spreadsheet'), import('./file-adapters/csv'), import('./file-adapters/json'), import('cfb/cfb.js')])
      result = { kind: 'warm', resources: [scope.location.href, ...performance.getEntriesByType('resource').map(entry => entry.name)] }
    }
    else {
      const adapters = await import('./file-adapters')
      if (payload.kind === 'file-scan') {
        document = undefined; matches = []
        document = await adapters.prepareFile(payload.file)
        result = adapters.scanDocument(document, payload.options)
        matches = result.matches
        detectionSignature = [...payload.options.detectionTypes].sort().join(',')
      }
      else {
        if (!document || [...payload.options.detectionTypes].sort().join(',') !== detectionSignature) throw new RedactionError('invalidOptions')
        result = await adapters.exportDocument(document, matches, payload.decisions, payload.options, payload.confirmed)
      }
    }
    scope.postMessage({ type: 'result', jobId, result } satisfies WorkerResponse<RedactionResult>, result.kind === 'file-export' ? [result.bytes.buffer as ArrayBuffer] : [])
  }
  catch (cause) {
    scope.postMessage({ type: 'error', jobId, error: { code: 'processing-failed', message: cause instanceof RedactionError ? cause.code : 'failed' } } satisfies WorkerResponse)
  }
}
