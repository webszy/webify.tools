export type ProcessingErrorCode =
  | 'cancelled'
  | 'invalid-input'
  | 'unsupported-format'
  | 'processing-failed'
  | 'worker-error'
  | 'unknown'

export class ProcessingError extends Error {
  readonly code: ProcessingErrorCode

  constructor(code: ProcessingErrorCode, message: string = code, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ProcessingError'
    this.code = code
  }
}

/** Processors check at entry and cooperative checkpoints, including after awaits. */
export function throwIfProcessingAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ProcessingError('cancelled', 'Processing cancelled', { cause: signal.reason })
  }
}
