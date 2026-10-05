import type { ProcessingErrorCode } from './errors'
import type { ProcessingProgress } from './types'
import { ProcessingError } from './errors'

export interface WorkerCancelRequest {
  type: 'cancel'
  jobId: string
}

export type WorkerRequest<TPayload = unknown> =
  | { type: 'process', jobId: string, payload: TPayload }
  | WorkerCancelRequest

export interface SerializedProcessingError {
  code: ProcessingErrorCode
  message: string
  stack?: string
}

export type WorkerResponse<TResult = unknown> =
  | { type: 'progress', jobId: string, progress: ProcessingProgress }
  | { type: 'result', jobId: string, result: TResult }
  | { type: 'error', jobId: string, error: SerializedProcessingError }

/** Send plain data only. Enable stack explicitly for development diagnostics. */
export function serializeProcessingError(error: unknown, includeStack = false): SerializedProcessingError {
  return {
    code: error instanceof ProcessingError ? error.code : 'unknown',
    message: error instanceof Error ? error.message : 'Unknown processing error',
    ...(includeStack && error instanceof Error && error.stack ? { stack: error.stack } : {}),
  }
}

export function deserializeProcessingError(error: SerializedProcessingError): ProcessingError {
  const restored = new ProcessingError(error.code, error.message)
  if (error.stack) restored.stack = error.stack
  return restored
}
