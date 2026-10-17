import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { loadPdfjs } from '../pdf/loader'
import { PDF_NO_TEXT_MESSAGE, PDF_PASSWORD_MESSAGE, PDF_UNREADABLE_MESSAGE } from './messages'

/**
 * PDF text-layer extraction.
 *
 * Runs entirely in the browser with PDF.js: the file bytes are never uploaded,
 * and no rendering or OCR is involved. Only the text layer is read, so a
 * scanned or image-only PDF yields no text and is reported as an error rather
 * than as `0 words`.
 *
 * The extracted string is handed to `analyzeText()`; this module counts nothing.
 */

/** The subset of a PDF.js text item this module reads. */
export interface PdfTextItem {
  str?: string
  width?: number
  hasEOL?: boolean
  transform?: number[]
}

/** A vertical move larger than this fraction of the font size starts a new line. */
const LINE_BREAK_RATIO = 0.4
/** A horizontal gap larger than this fraction of the font size becomes a space. */
const SPACE_GAP_RATIO = 0.25

/**
 * Join positioned text runs into readable text.
 *
 * PDF.js returns positioned runs, not lines or words. Runs on a new baseline
 * start a new line, and a visible horizontal gap between runs becomes a space so
 * words that are positioned rather than spaced do not run together.
 */
export function pdfItemsToText(items: readonly PdfTextItem[]): string {
  let text = ''
  let previousX: number | null = null
  let previousY: number | null = null
  let previousWidth = 0

  for (const item of items) {
    const str = typeof item.str === 'string' ? item.str : ''
    const transform = item.transform
    const x = transform?.[4]
    const y = transform?.[5]
    const fontSize = Math.abs(transform?.[3] ?? 0) || Math.abs(transform?.[0] ?? 0) || 10

    if (str) {
      if (previousY !== null && y !== undefined && Math.abs(y - previousY) > Math.max(1, fontSize * LINE_BREAK_RATIO)) {
        if (text && !text.endsWith('\n')) text += '\n'
      }
      else if (previousX !== null && x !== undefined && x - (previousX + previousWidth) > fontSize * SPACE_GAP_RATIO) {
        if (text && !text.endsWith(' ') && !text.endsWith('\n')) text += ' '
      }
      text += str
    }

    if (x !== undefined) previousX = x
    if (y !== undefined) previousY = y
    previousWidth = item.width ?? 0

    if (item.hasEOL) {
      if (text && !text.endsWith('\n')) text += '\n'
      previousX = null
      previousY = null
      previousWidth = 0
    }
  }

  return text
}

function isPasswordError(error: unknown): boolean {
  return error instanceof Error && error.name === 'PasswordException'
}

function isCancelled(error: unknown, signal?: AbortSignal): boolean {
  return signal?.aborted === true || (error instanceof Error && error.name === 'AbortException')
}

export interface PdfTextResult {
  text: string
  pageCount: number
}

/**
 * Extract the text layer of every page, in page order.
 *
 * A PDF with no text layer is an error, not an empty document: OCR is out of
 * scope, so the page shows an explanation instead of a misleading `0 words`.
 */
export async function extractPdfText(bytes: Uint8Array, signal?: AbortSignal): Promise<PdfTextResult> {
  // The page aborts this when another file is chosen, so stop before doing work
  // rather than parsing a document nobody is waiting for.
  throwIfProcessingAborted(signal)

  const pdfjs = await loadPdfjs()
  throwIfProcessingAborted(signal)

  const task = pdfjs.getDocument({
    // PDF.js takes ownership of the buffer, so hand it a copy.
    data: bytes.slice(),
    isEvalSupported: false,
    useSystemFonts: true,
  })

  try {
    const document = await task.promise
    const pageCount = document.numPages
    const pages: string[] = []
    try {
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        throwIfProcessingAborted(signal)
        const page = await document.getPage(pageNumber)
        const content = await page.getTextContent()
        pages.push(pdfItemsToText(content.items as readonly PdfTextItem[]))
        page.cleanup()
      }
    }
    finally {
      await document.destroy()
    }
    const text = pages.join('\n')
    if (!text.trim()) throw new ProcessingError('invalid-input', PDF_NO_TEXT_MESSAGE)
    return { text, pageCount }
  }
  catch (cause) {
    if (cause instanceof ProcessingError) throw cause
    if (isCancelled(cause, signal)) throw new ProcessingError('cancelled', 'Processing cancelled', { cause })
    if (isPasswordError(cause)) throw new ProcessingError('unsupported-format', PDF_PASSWORD_MESSAGE, { cause })
    throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE, { cause })
  }
}
