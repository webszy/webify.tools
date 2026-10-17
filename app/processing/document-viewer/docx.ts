import type { WindowLike } from 'dompurify'
import { ProcessingError } from '../errors'
import {
  DOCX_PASSWORD_MESSAGE,
  DOCX_UNREADABLE_MESSAGE,
  VIEWER_NO_CONTENT_MESSAGE,
} from './messages'
import { sanitizeDocumentHtml, type SanitizedDocumentHtml } from './sanitize'

/**
 * DOCX → sanitized markup.
 *
 * A `.docx` is a ZIP of XML parts, so it is a container of untrusted markup rather
 * than a document. Two properties of the chosen parser do most of the work, and
 * both are structural rather than configuration:
 *
 *  - mammoth reads a fixed, small set of parts — the main document, numbering,
 *    styles, relationships and embedded images. **It has no code path for
 *    `altChunk`**, the feature that lets a document embed a foreign HTML fragment
 *    as a sibling part. An `altChunk` is therefore inert because nothing reads it,
 *    which is a stronger guarantee than switching the feature off.
 *  - it emits a narrow semantic subset — `p`, `h1`–`h6`, `ul`/`ol`, `table`,
 *    `strong`, `em`, `a`, `img` — that matches the sanitizer's allowlist closely.
 *
 * `docx-preview` and `@vue-office/docx` were rejected for exactly this reason:
 * both target "render the DOCX as HTML", they support `altChunk` by design, and
 * their output is meant to be placed in the DOM. This module never renders.
 *
 * Even so, mammoth's output is sanitized before it goes anywhere. Hyperlink
 * targets come from the document's own relationships part, and a relationship can
 * point at a `javascript:` URL as easily as at a website. Embedded images are
 * inlined as `data:` URIs and then re-judged: an SVG or EMF, which Word can embed
 * just as easily as a PNG, is refused and replaced with a placeholder.
 */

/** A `.docx` is a ZIP archive; an encrypted Office file is an OLE2 container. */
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04]
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0]

/** The one part every WordprocessingML package must contain. */
const DOCX_MAIN_PART = 'word/document.xml'

function matchesAt(bytes: Uint8Array, signature: readonly number[]): boolean {
  return bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte)
}

function containsAscii(bytes: Uint8Array, needle: string): boolean {
  const first = needle.charCodeAt(0)
  const limit = bytes.length - needle.length
  for (let start = 0; start <= limit; start += 1) {
    if (bytes[start] !== first) continue
    let matched = true
    for (let index = 1; index < needle.length; index += 1) {
      if (bytes[start + index] !== needle.charCodeAt(index)) { matched = false; break }
    }
    if (matched) return true
  }
  return false
}

/** A standalone `ArrayBuffer` for mammoth, without copying the whole file twice. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer as ArrayBuffer
    : (bytes.buffer as ArrayBuffer).slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

export interface DocxRenderOptions {
  /** Supplied by the Node test runner, which has no global window. */
  window?: WindowLike
  blockedImageText?: string
}

/**
 * Re-check the container before parsing.
 *
 * `detect.ts` already refused anything that is not a WordprocessingML package.
 * Checking again here means this module is safe to call on its own, which is what
 * makes it testable without going through the whole pipeline.
 */
function assertDocxContainer(bytes: Uint8Array): void {
  if (!bytes.length) throw new ProcessingError('invalid-input', DOCX_UNREADABLE_MESSAGE)
  if (matchesAt(bytes, OLE_SIGNATURE)) throw new ProcessingError('unsupported-format', DOCX_PASSWORD_MESSAGE)
  if (!matchesAt(bytes, ZIP_SIGNATURE)) throw new ProcessingError('invalid-input', DOCX_UNREADABLE_MESSAGE)
  if (!containsAscii(bytes, DOCX_MAIN_PART)) throw new ProcessingError('invalid-input', DOCX_UNREADABLE_MESSAGE)
}

export async function renderDocx(bytes: Uint8Array, options: DocxRenderOptions = {}): Promise<SanitizedDocumentHtml> {
  assertDocxContainer(bytes)

  const mammoth = await import('mammoth/mammoth.browser.js')
  let html: string
  try {
    const result = await mammoth.default.convertToHtml(
      { arrayBuffer: toArrayBuffer(bytes) },
      {
        // Explicit rather than inherited: images become `data:` URIs so the
        // preview has no reason to reach the network, and the sanitizer can then
        // decide image type by image type.
        convertImage: mammoth.default.images.dataUri,
        // Keep the default, and say so: a document must not be able to make the
        // parser read a file outside its own archive.
        externalFileAccess: false,
      },
    )
    html = result.value ?? ''
  }
  catch (cause) {
    if (cause instanceof ProcessingError) throw cause
    throw new ProcessingError('invalid-input', DOCX_UNREADABLE_MESSAGE, { cause })
  }

  const sanitized = sanitizeDocumentHtml(html, options)
  if (!sanitized.html.trim()) throw new ProcessingError('invalid-input', VIEWER_NO_CONTENT_MESSAGE)
  return sanitized
}
