import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { loadPdfjs, securePdfParams } from '../pdf/loader'
import { PDF_PASSWORD_MESSAGE, PDF_UNREADABLE_MESSAGE } from './messages'
import { isSafeLinkUrl } from './sanitize'

/**
 * PDF → canvas pages, with links handed to the parent page.
 *
 * A PDF never becomes HTML here. Pages are drawn onto a `<canvas>`, which cannot
 * execute anything, and the only other thing read from the file is a list of link
 * annotations — as data. There is no annotation layer, so no annotation appearance
 * is created as DOM, and no annotation action is ever dispatched.
 *
 * Everything that could execute is switched off in `pdf/loader.ts`, and the
 * reasoning for each switch is recorded there rather than here.
 */

/**
 * `AnnotationMode.DISABLE` from PDF.js.
 *
 * The viewer draws its own link overlays so the sandbox story stays simple: a link
 * is a real element in the Webify page, created by Webify, with a URL that passed
 * the same policy the sanitizer applies. Letting PDF.js bake annotation appearance
 * into the bitmap would only add drawing code we do not need.
 */
const ANNOTATION_MODE_DISABLE = 0

/** A bitmap this large is already far past a comfortable preview. */
const MAX_DEVICE_PIXEL_RATIO = 2

/** `%PDF-`, checked again so this module is safe to call on its own. */
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]

/** A link annotation, positioned in CSS pixels relative to the rendered page. */
export interface PdfLinkAnnotation {
  /** Validated absolute `http:`, `https:` or `mailto:` URL. */
  url: string
  left: number
  top: number
  width: number
  height: number
}

export interface PdfPageView {
  /** Rendered size in CSS pixels. */
  width: number
  height: number
  links: readonly PdfLinkAnnotation[]
}

export interface PdfDocument {
  readonly pageCount: number
  /** Draw one page into `canvas`, sized to `targetWidth` CSS pixels. */
  renderPage(pageNumber: number, canvas: HTMLCanvasElement, targetWidth: number, signal?: AbortSignal): Promise<PdfPageView>
  destroy(): Promise<void>
}

function hasPdfSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PDF_SIGNATURE.length) return false
  return PDF_SIGNATURE.every((byte, index) => bytes[index] === byte)
}

function isPasswordError(error: unknown): boolean {
  return error instanceof Error && error.name === 'PasswordException'
}

function isCancelled(error: unknown, signal?: AbortSignal): boolean {
  return signal?.aborted === true || (error instanceof Error && error.name === 'AbortException')
}

/**
 * Read the link annotations of a page as data.
 *
 * PDF.js exposes `url` when it could validate a target itself and `unsafeUrl` when
 * it could not. Neither verdict is trusted: both are re-checked with the same
 * policy the HTML sanitizer uses, so a `javascript:` target that PDF.js chose to
 * report is dropped here as well. Links with only an internal destination are
 * skipped — they would navigate inside a viewer this page does not have.
 */
function readLinks(page: { getAnnotations: (options: { intent: string }) => Promise<Array<Record<string, unknown>>> }, viewport: { convertToViewportRectangle: (rect: number[]) => number[] }): Promise<PdfLinkAnnotation[]> {
  return page.getAnnotations({ intent: 'display' }).then((annotations) => {
    const links: PdfLinkAnnotation[] = []
    for (const annotation of annotations) {
      if (annotation.subtype !== 'Link') continue
      const candidate = typeof annotation.url === 'string'
        ? annotation.url
        : typeof annotation.unsafeUrl === 'string' ? annotation.unsafeUrl : null
      if (!candidate || !isSafeLinkUrl(candidate)) continue
      const rect = annotation.rect
      if (!Array.isArray(rect) || rect.length !== 4 || !rect.every(value => typeof value === 'number' && Number.isFinite(value))) continue
      const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(rect as number[])
      if (![x1, y1, x2, y2].every(value => Number.isFinite(value))) continue
      const width = Math.abs((x2 ?? 0) - (x1 ?? 0))
      const height = Math.abs((y2 ?? 0) - (y1 ?? 0))
      if (width < 1 || height < 1) continue
      links.push({
        url: candidate,
        left: Math.min(x1 ?? 0, x2 ?? 0),
        top: Math.min(y1 ?? 0, y2 ?? 0),
        width,
        height,
      })
    }
    return links
  })
}

export async function openPdf(bytes: Uint8Array, signal?: AbortSignal): Promise<PdfDocument> {
  if (!bytes.length) throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE)
  if (!hasPdfSignature(bytes)) throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE)

  throwIfProcessingAborted(signal)
  const pdfjs = await loadPdfjs()
  throwIfProcessingAborted(signal)

  const task = pdfjs.getDocument(securePdfParams(bytes))

  let document: Awaited<typeof task.promise>
  try {
    document = await task.promise
  }
  catch (cause) {
    if (isCancelled(cause, signal)) throw new ProcessingError('cancelled', 'Processing cancelled', { cause })
    if (isPasswordError(cause)) throw new ProcessingError('unsupported-format', PDF_PASSWORD_MESSAGE, { cause })
    throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE, { cause })
  }

  const pageCount = document.numPages
  let destroyed = false
  const activeRenders = new Map<HTMLCanvasElement, { cancel: () => void, promise: Promise<void> }>()

  const onAbort = () => { for (const render of activeRenders.values()) render.cancel() }
  signal?.addEventListener('abort', onAbort, { once: true })

  return {
    pageCount,

    async renderPage(pageNumber, canvas, targetWidth, renderSignal) {
      throwIfProcessingAborted(renderSignal)
      throwIfProcessingAborted(signal)
      if (destroyed) throw new ProcessingError('cancelled', 'Processing cancelled')
      if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pageCount) {
        throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE)
      }

      const page = await document.getPage(pageNumber)
      try {
        // PDF.js must release the canvas before a resize or replacement render.
        while (activeRenders.has(canvas)) {
          const previous = activeRenders.get(canvas)!
          previous.cancel()
          await previous.promise.catch(() => {})
          if (activeRenders.get(canvas) === previous) activeRenders.delete(canvas)
        }
        throwIfProcessingAborted(renderSignal)
        throwIfProcessingAborted(signal)
        if (destroyed) throw new ProcessingError('cancelled', 'Processing cancelled')
        const unscaled = page.getViewport({ scale: 1 })
        // Never enlarge: a small page scaled up is blurry, not more readable.
        const scale = targetWidth > 0 ? Math.min(targetWidth / unscaled.width, 4) : 1
        const viewport = page.getViewport({ scale })

        const ratio = Math.min(globalThis.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO)
        const pixelWidth = Math.max(1, Math.floor(viewport.width * ratio))
        const pixelHeight = Math.max(1, Math.floor(viewport.height * ratio))
        canvas.width = pixelWidth
        canvas.height = pixelHeight
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`

        const renderTask = page.render({
          canvas,
          viewport,
          annotationMode: ANNOTATION_MODE_DISABLE,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        })
        activeRenders.set(canvas, renderTask)
        const cancelRender = () => renderTask.cancel()
        renderSignal?.addEventListener('abort', cancelRender, { once: true })
        try {
          await renderTask.promise
          throwIfProcessingAborted(renderSignal)
          throwIfProcessingAborted(signal)
        }
        finally {
          renderSignal?.removeEventListener('abort', cancelRender)
          if (activeRenders.get(canvas) === renderTask) activeRenders.delete(canvas)
        }

        const links = await readLinks(
          page as unknown as Parameters<typeof readLinks>[0],
          viewport as unknown as Parameters<typeof readLinks>[1],
        )
        return { width: viewport.width, height: viewport.height, links }
      }
      catch (cause) {
        if (destroyed || isCancelled(cause, renderSignal) || isCancelled(cause, signal)) throw new ProcessingError('cancelled', 'Processing cancelled', { cause })
        if (cause instanceof ProcessingError) throw cause
        throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE, { cause })
      }
      finally {
        page.cleanup()
      }
    },

    async destroy() {
      if (destroyed) return
      destroyed = true
      signal?.removeEventListener('abort', onAbort)
      onAbort()
      await document.destroy()
    },
  }
}
