export interface ProcessingProgress {
  /** Fraction completed, from 0 to 1 (not a percentage). */
  value: number
  stage?: string
  message?: string
}

export interface ProcessorContext {
  signal?: AbortSignal
  onProgress?: (progress: ProcessingProgress) => void
}

export interface Processor<TInput, TOutput> {
  process(input: TInput, context?: ProcessorContext): Promise<TOutput>
}

/** NaN means no measurable progress; infinities clamp to the endpoints. */
export function clampProgress(value: number): number {
  return Number.isNaN(value) ? 0 : Math.min(1, Math.max(0, value))
}
