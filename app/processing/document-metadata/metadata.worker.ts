/// <reference lib="webworker" />
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { inspectDocument, readDocumentFile, removeDocumentMetadata } from './engine'
import { publicMetadataError, type InspectionResult, type RemovalResult } from './types'
import type { MetadataJob } from './task'

const scope = self as DedicatedWorkerGlobalScope
// Third-party parser diagnostics may contain document fragments. Only fixed codes leave this worker.
for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) console[method] = () => {}

scope.onmessage = async ({ data }: MessageEvent<WorkerRequest<MetadataJob>>) => {
  if (data.type !== 'process') return
  const { jobId, payload } = data
  try {
    const { bytes, format } = await readDocumentFile(payload.file)
    const result: InspectionResult | RemovalResult = payload.kind === 'inspect'
      ? await inspectDocument(bytes, format)
      : await removeDocumentMetadata(bytes, format, (stage) => {
          scope.postMessage({ type: 'progress', jobId, progress: { value: stage === 'verifying' ? 0.75 : 0.25, stage } } satisfies WorkerResponse)
        })
    const transfer = payload.kind === 'remove' ? [(result as RemovalResult).bytes.buffer as ArrayBuffer] : []
    scope.postMessage({ type: 'result', jobId, result } satisfies WorkerResponse<InspectionResult | RemovalResult>, transfer)
  }
  catch (cause) {
    scope.postMessage({ type: 'error', jobId, error: { code: 'processing-failed', message: publicMetadataError(cause) } } satisfies WorkerResponse)
  }
}
