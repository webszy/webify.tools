import { ProcessingError } from '../errors'
import type { ProcessingProgress } from '../types'

export const PDF_PASSWORD_MESSAGE = 'This PDF is password-protected and isn’t supported yet.'
export const PDF_UNREADABLE_MESSAGE = 'Unable to read this PDF.'

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d] // %PDF-

export interface PdfTaskContext {
  signal?: AbortSignal
  onProgress?: (progress: ProcessingProgress) => void
  /** Worker jobs cannot receive an AbortSignal. They check this between awaits. */
  isCancelled?: () => boolean
}

export function checkpoint(context?: PdfTaskContext): void {
  if (context?.isCancelled?.() || context?.signal?.aborted) {
    throw new ProcessingError('cancelled', 'Processing cancelled', { cause: context.signal?.reason })
  }
}

/** True when %PDF- appears inside the first 1024 bytes, per the PDF header rule. */
export function hasPdfSignature(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024)
  const last = limit - PDF_SIGNATURE.length
  for (let index = 0; index <= last; index++) {
    if (PDF_SIGNATURE.every((byte, offset) => bytes[index + offset] === byte)) return true
  }
  return false
}

function isEncryptedCause(cause: unknown): boolean {
  return cause instanceof Error && (cause.name === 'EncryptedPDFError' || /is encrypted/i.test(cause.message))
}

export async function loadPdf(bytes: Uint8Array, context: PdfTaskContext = {}) {
  checkpoint(context)
  if (!hasPdfSignature(bytes)) throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE)
  const { PDFDocument } = await import('pdf-lib')
  checkpoint(context)
  try {
    const document = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: false })
    checkpoint(context)
    if (document.isEncrypted) throw new ProcessingError('unsupported-format', PDF_PASSWORD_MESSAGE)
    if (document.getPageCount() < 1) throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE)
    return document
  }
  catch (cause) {
    checkpoint(context)
    if (cause instanceof ProcessingError) throw cause
    if (isEncryptedCause(cause)) throw new ProcessingError('unsupported-format', PDF_PASSWORD_MESSAGE, { cause })
    throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE, { cause })
  }
}

/** Read page count locally. pdf-lib is imported only when this runs. */
export async function readPdfInfo(file: File, signal?: AbortSignal): Promise<{ pageCount: number }> {
  const context: PdfTaskContext = { signal }
  checkpoint(context)
  const bytes = new Uint8Array(await file.arrayBuffer())
  checkpoint(context)
  const document = await loadPdf(bytes, context)
  return { pageCount: document.getPageCount() }
}
