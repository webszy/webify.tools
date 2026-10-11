import { ProcessingError } from '../errors'

const KNOWN = new Set([
  'Animated images aren’t supported yet.',
  'Unsupported image format.',
  'Unable to read this image.',
  'Unable to export this image.',
  'This image is too large for your browser to process.',
])

/** Map decoder and canvas failures onto the tool's short inline copy. */
export function toRedactionError(cause: unknown): ProcessingError {
  if (cause instanceof ProcessingError) {
    if (cause.code === 'cancelled' || cause.code === 'worker-error') return cause
    if (/animated/i.test(cause.message)) return new ProcessingError('unsupported-format', 'Animated images aren’t supported yet.', { cause })
    if (KNOWN.has(cause.message)) return cause
    if (cause.code === 'unsupported-format') return new ProcessingError('unsupported-format', 'Unsupported image format.', { cause })
    if (/too large/i.test(cause.message)) return new ProcessingError('processing-failed', 'This image is too large for your browser to process.', { cause })
    if (cause.code === 'invalid-input') return new ProcessingError('invalid-input', 'Unable to read this image.', { cause })
    return new ProcessingError('processing-failed', 'Unable to export this image.', { cause })
  }
  const details = cause instanceof Error ? `${cause.name} ${cause.message}` : String(cause)
  if (/RangeError|QuotaExceededError|IndexSizeError|out of memory|memory access|allocation|canvas/i.test(details)) {
    return new ProcessingError('processing-failed', 'This image is too large for your browser to process.', { cause })
  }
  return new ProcessingError('processing-failed', 'Unable to export this image.', { cause })
}
