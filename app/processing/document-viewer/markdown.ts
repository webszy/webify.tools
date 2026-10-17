import type { WindowLike } from 'dompurify'
import MarkdownIt from 'markdown-it'
import { ProcessingError } from '../errors'
import { VIEWER_NO_CONTENT_MESSAGE } from './messages'
import { sanitizeDocumentHtml, type SanitizedDocumentHtml } from './sanitize'

/**
 * Markdown → sanitized markup.
 *
 * Markdown is the format this project's own editor speaks, which changes nothing
 * about its trust level: the source is untrusted input like any other. Two parser
 * settings keep that honest.
 *
 *   `html: false`   raw HTML in the source is escaped, never passed through. A
 *                   `<script>` block in a `.md` file becomes visible text.
 *   `linkify: false` bare URLs are not turned into links the author never wrote.
 *
 * The remaining features are the safe, structural subset: CommonMark, tables,
 * code fences, task lists. No diagram engine, no external media embedding, no
 * syntax highlighter — none of them are needed to read a document, and each one
 * would be another library parsing attacker-controlled text.
 *
 * markdown-it applies its own protocol check to link targets. That is treated as
 * a second opinion, not as the guarantee: every URL it emits is judged again by
 * `sanitize.ts`, which is the only component whose verdict matters.
 */

const parser = new MarkdownIt({
  html: false,
  linkify: false,
  typographer: false,
  breaks: false,
})

export interface MarkdownRenderOptions {
  /** Supplied by the Node test runner, which has no global window. */
  window?: WindowLike
  blockedImageText?: string
}

export function renderMarkdown(source: string, options: MarkdownRenderOptions = {}): SanitizedDocumentHtml {
  if (!source.trim()) throw new ProcessingError('invalid-input', VIEWER_NO_CONTENT_MESSAGE)
  return sanitizeDocumentHtml(parser.render(source), options)
}
