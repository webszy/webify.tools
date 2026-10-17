import type { WindowLike } from 'dompurify'
import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { detectViewerFormat } from './detect'
import { parseLegacyDoc } from './doc'
import { renderDocx } from './docx'
import {
  VIEWER_EMPTY_MESSAGE,
  VIEWER_READ_FAILED_MESSAGE,
  VIEWER_TOO_LARGE_MESSAGE,
} from './messages'
import { renderMarkdown } from './markdown'
import { openPdf, type PdfDocument } from './pdf'
import { decodeTextBytes, parsePlainText } from './text'
import type { ViewerDocument, ViewerFormat, ViewerMeta, ViewerPhase } from './types'

/**
 * The Document Viewer pipeline, end to end.
 *
 *     file bytes
 *       → detect   (extension + MIME + signature must agree, or refuse)
 *       → parse    (a format-specific parser, never a generic renderer)
 *       → render   (plain text, safe blocks, sanitized markup, or a canvas)
 *       → surface  (the page, or an opaque-origin sandbox)
 *
 * The file is never uploaded, and no stage in the chain turns document content
 * into something the browser will execute. Choosing a format is a routing decision
 * made by `detect.ts`; it is not a security decision, because every format is
 * treated as hostile regardless of what it claims to be.
 */

/** Guard for browser memory: larger files are refused instead of crashing the tab. */
export const VIEWER_MAX_BYTES = 50 * 1024 * 1024

export interface OpenDocumentOptions {
  signal?: AbortSignal
  onPhase?: (phase: ViewerPhase) => void
  /** Supplied by the Node test runner, which has no global window. */
  window?: WindowLike
  /** Copy for the placeholder that replaces a refused image. */
  blockedImageText?: string
}

export interface OpenedDocument {
  document: ViewerDocument
  /**
   * The live PDF handle, when the format is PDF.
   *
   * Pages are rendered lazily by the viewer, so the parsed document cannot carry
   * bitmaps and the caller owns the handle's lifetime. `destroy()` releases it.
   */
  pdf?: PdfDocument
  destroy: () => Promise<void>
}

async function readBytes(file: File): Promise<Uint8Array> {
  try {
    return new Uint8Array(await file.arrayBuffer())
  }
  catch (cause) {
    throw new ProcessingError('invalid-input', VIEWER_READ_FAILED_MESSAGE, { cause })
  }
}

function metaFor(format: ViewerFormat, file: File, extra: Partial<ViewerMeta> = {}): ViewerMeta {
  return { format, name: file.name, size: file.size, ...extra }
}

export async function openDocument(file: File, options: OpenDocumentOptions = {}): Promise<OpenedDocument> {
  const { signal, onPhase } = options
  const noopDestroy = async () => {}

  throwIfProcessingAborted(signal)
  if (file.size === 0) throw new ProcessingError('invalid-input', VIEWER_EMPTY_MESSAGE)
  if (file.size > VIEWER_MAX_BYTES) throw new ProcessingError('invalid-input', VIEWER_TOO_LARGE_MESSAGE)

  onPhase?.('reading')
  const bytes = await readBytes(file)
  throwIfProcessingAborted(signal)

  onPhase?.('verifying')
  const format = detectViewerFormat(bytes, file.name, file.type)
  throwIfProcessingAborted(signal)

  onPhase?.('parsing')

  if (format === 'txt') {
    const preview = parsePlainText(bytes)
    return {
      document: { kind: 'text', meta: metaFor(format, file, { truncated: preview.truncated }), text: preview.text },
      destroy: noopDestroy,
    }
  }

  if (format === 'md') {
    const rendered = renderMarkdown(decodeTextBytes(bytes), options)
    return {
      document: { kind: 'html', meta: metaFor(format, file), html: rendered.html, links: rendered.links },
      destroy: noopDestroy,
    }
  }

  if (format === 'docx') {
    const rendered = await renderDocx(bytes, options)
    return {
      document: { kind: 'html', meta: metaFor(format, file), html: rendered.html, links: rendered.links },
      destroy: noopDestroy,
    }
  }

  if (format === 'doc') {
    const blocks = await parseLegacyDoc(bytes)
    return {
      document: { kind: 'blocks', meta: metaFor(format, file), blocks },
      destroy: noopDestroy,
    }
  }

  const pdf = await openPdf(bytes, signal)
  return {
    document: {
      kind: 'pdf',
      meta: metaFor(format, file, { pageCount: pdf.pageCount }),
      bytes,
      pageCount: pdf.pageCount,
    },
    pdf,
    destroy: () => pdf.destroy(),
  }
}
