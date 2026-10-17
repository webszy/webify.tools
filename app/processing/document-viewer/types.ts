/**
 * Document Viewer — result types.
 *
 * Every value described here has already been parsed out of an untrusted file.
 * Nothing in this module carries raw file markup that has not been through
 * `sanitize.ts`, and nothing carries an executable payload: a `.doc` becomes a
 * list of text blocks, a `.docx` or `.md` becomes sanitized markup for an
 * opaque-origin sandbox, a `.txt` stays a plain string, and a PDF stays bytes
 * that only PDF.js ever reads.
 */

/** Formats the Document Viewer can preview. */
export const VIEWER_FORMATS = ['pdf', 'doc', 'docx', 'txt', 'md'] as const

export type ViewerFormat = typeof VIEWER_FORMATS[number]

/** Facts about the file itself, shown beside the preview. */
export interface ViewerMeta {
  /** Format chosen by `detect.ts`. The renderer is selected from this. */
  format: ViewerFormat
  /** Original file name. Rendered as text only, never as markup. */
  name: string
  /** File size in bytes. */
  size: number
  /** PDF only: number of pages in the document. */
  pageCount?: number
  /** True when only the beginning of a very large document is shown. */
  truncated?: boolean
}

/** One block of legacy `.doc` body text. */
export interface DocTextBlock {
  type: 'paragraph'
  text: string
}

/**
 * A parsed document, ready to render.
 *
 * `kind` selects the renderer and, more importantly, says which trust boundary
 * applies: `text` and `blocks` never touch an HTML sink at all, while `html` is
 * only ever placed inside the sandboxed document surface.
 */
export type ViewerDocument =
  | { kind: 'text', meta: ViewerMeta, text: string }
  | { kind: 'html', meta: ViewerMeta, html: string, links: readonly string[] }
  | { kind: 'blocks', meta: ViewerMeta, blocks: readonly DocTextBlock[] }
  | { kind: 'pdf', meta: ViewerMeta, bytes: Uint8Array, pageCount: number }

/** Coarse, honest progress steps for the status line. */
export type ViewerPhase = 'reading' | 'verifying' | 'parsing' | 'rendering'
