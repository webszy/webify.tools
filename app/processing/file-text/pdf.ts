import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { loadPdfjs, securePdfParams } from '../pdf/loader'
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

export async function readPdfTextPages(bytes: Uint8Array, signal?: AbortSignal, limits?: { pages: number, characters: number, runs: number }): Promise<string[]> {
  throwIfProcessingAborted(signal)

  const pdfjs = await loadPdfjs()
  throwIfProcessingAborted(signal)

  const task = pdfjs.getDocument(limits ? { ...securePdfParams(bytes), stopAtErrors: true } : {
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: true,
  })
  let destroyed: Promise<void> | undefined
  let cancelRead: (() => void) | undefined
  const destroy = () => destroyed ??= task.destroy()
  const abort = () => {
    cancelRead?.()
    void destroy().catch(() => {})
  }
  signal?.addEventListener('abort', abort, { once: true })

  try {
    const document = await task.promise
    const pageCount = document.numPages
    const tooLarge = () => new ProcessingError('invalid-input', 'tooLarge')
    if (limits && pageCount > limits.pages) throw tooLarge()
    const pages: string[] = []
    let characters = 0
    let runs = 0
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      throwIfProcessingAborted(signal)
      const page = await document.getPage(pageNumber)
      throwIfProcessingAborted(signal)
      const reader = page.streamTextContent().getReader()
      cancelRead = () => { void reader.cancel().catch(() => {}) }
      try {
        const items: PdfTextItem[] = []
        while (true) {
          const { value, done } = await reader.read()
          throwIfProcessingAborted(signal)
          if (done) break
          for (const item of value.items as PdfTextItem[]) {
            characters += (item.str?.length ?? 0) + 1
            if (limits && (++runs > limits.runs || characters > limits.characters)) throw tooLarge()
            items.push(item)
          }
        }
        pages.push(pdfItemsToText(items))
      }
      finally {
        cancelRead = undefined
        if (!signal?.aborted) await reader.cancel().catch(() => {})
        page.cleanup()
      }
    }
    if (!pages.some(page => page.trim())) throw new ProcessingError('invalid-input', PDF_NO_TEXT_MESSAGE)
    return pages
  }
  catch (cause) {
    if (cause instanceof ProcessingError) throw cause
    if (isCancelled(cause, signal)) throw new ProcessingError('cancelled', 'Processing cancelled', { cause })
    if (isPasswordError(cause)) throw new ProcessingError('unsupported-format', PDF_PASSWORD_MESSAGE, { cause })
    throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE, { cause })
  }
  finally {
    signal?.removeEventListener('abort', abort)
    await destroy().catch(() => {})
  }
}

export async function extractPdfText(bytes: Uint8Array, signal?: AbortSignal): Promise<PdfTextResult> {
  const pages = await readPdfTextPages(bytes, signal)
  return { text: pages.join('\n'), pageCount: pages.length }
}
