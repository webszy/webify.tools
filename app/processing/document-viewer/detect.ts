import { ProcessingError } from '../errors'
import {
  VIEWER_EMPTY_MESSAGE,
  VIEWER_TYPE_MISMATCH_MESSAGE,
  VIEWER_UNSUPPORTED_MESSAGE,
} from './messages'
import type { ViewerFormat } from './types'

/**
 * Secure format detection for untrusted files.
 *
 * An extension is a routing hint, never a security decision. Detection therefore
 * requires the *declared* type (extension, then MIME) and the *actual* bytes to
 * agree, and every disagreement fails closed: the file is rejected instead of
 * being handed to a renderer that would have to guess.
 *
 * The three signals are deliberately kept separate:
 *
 *   extension  →  what the file claims to be
 *   MIME type  →  what the browser claims it is
 *   signature  →  what it actually is
 *
 * Only the last one is evidence.
 */

/** `%PDF-` — the PDF header. Acrobat tolerates a small offset, so does this. */
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]
/** OLE2 / CFB compound file: `D0 CF 11 E0 A1 B1 1A E1`. Also used by `.xls`. */
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
/** ZIP local file header, the container `.docx` is built on. */
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04]
/** ZIP end-of-central-directory: an empty archive, never a document. */
const ZIP_EMPTY_SIGNATURE = [0x50, 0x4b, 0x05, 0x06]

/** The PDF header must appear within the first kilobyte to count. */
const PDF_HEADER_WINDOW = 1024

/**
 * The one part every WordprocessingML package must contain. ZIP entry names are
 * stored uncompressed in the local header and the central directory, so the
 * literal name is always present in the bytes. Its absence is what separates a
 * real `.docx` from a `.xlsx` or a plain archive wearing the extension.
 */
const DOCX_MAIN_PART = 'word/document.xml'

/** What the bytes say, independent of any name. `zip` is an unclassified archive. */
type SignatureKind = ViewerFormat | 'text' | 'zip'

const EXTENSION_FORMATS: Record<string, ViewerFormat> = {
  pdf: 'pdf',
  doc: 'doc',
  docx: 'docx',
  txt: 'txt',
  md: 'md',
}

const MIME_FORMATS: Record<string, ViewerFormat> = {
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
}

/** Binary formats carry an executable parser; text formats are rendered as text. */
function kindOf(format: ViewerFormat): 'binary' | 'text' {
  return format === 'txt' || format === 'md' ? 'text' : 'binary'
}

function isBinaryFormat(value: SignatureKind): value is ViewerFormat {
  return value !== 'text' && value !== 'zip'
}

/** Lower-case extension without the dot, or `''` when there is none. */
export function fileExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const dot = base.lastIndexOf('.')
  if (dot <= 0 || dot === base.length - 1) return ''
  return base.slice(dot + 1).toLowerCase()
}

/** Format implied by the file name alone. */
export function formatFromExtension(name: string): ViewerFormat | null {
  return EXTENSION_FORMATS[fileExtension(name)] ?? null
}

/** Format implied by the browser-reported MIME type alone. */
export function formatFromMime(mimeType: string): ViewerFormat | null {
  return MIME_FORMATS[mimeType.trim().toLowerCase()] ?? null
}

function matchesAt(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (offset + signature.length > bytes.length) return false
  return signature.every((byte, index) => bytes[offset + index] === byte)
}

/** Byte offset of an ASCII needle, or -1. Used for the ZIP package structure. */
function indexOfAscii(bytes: Uint8Array, needle: string): number {
  const first = needle.charCodeAt(0)
  const limit = bytes.length - needle.length
  for (let start = 0; start <= limit; start += 1) {
    if (bytes[start] !== first) continue
    let matched = true
    for (let index = 1; index < needle.length; index += 1) {
      if (bytes[start + index] !== needle.charCodeAt(index)) { matched = false; break }
    }
    if (matched) return start
  }
  return -1
}

/**
 * Classify the bytes.
 *
 * `text` means "no binary container was recognised", which is the only thing a
 * signature check can honestly say about a plain-text file.
 */
export function signatureFormat(bytes: Uint8Array): SignatureKind {
  if (matchesAt(bytes, 0, OLE_SIGNATURE)) return 'doc'
  if (matchesAt(bytes, 0, ZIP_EMPTY_SIGNATURE)) return 'zip'
  if (matchesAt(bytes, 0, ZIP_SIGNATURE)) {
    return indexOfAscii(bytes, DOCX_MAIN_PART) >= 0 ? 'docx' : 'zip'
  }
  const headerEnd = Math.min(bytes.length, PDF_HEADER_WINDOW)
  for (let offset = 0; offset + PDF_SIGNATURE.length <= headerEnd; offset += 1) {
    if (matchesAt(bytes, offset, PDF_SIGNATURE)) return 'pdf'
  }
  return 'text'
}

/**
 * Decide which renderer may see this file, or refuse it.
 *
 * The declared type must exist and must agree with the signature. A file whose
 * bytes are a container the viewer cannot classify is refused outright, because
 * "probably fine" is not an acceptable answer for hostile input.
 */
export function detectViewerFormat(bytes: Uint8Array, name: string, mimeType = ''): ViewerFormat {
  if (!bytes.length) throw new ProcessingError('invalid-input', VIEWER_EMPTY_MESSAGE)

  const actual = signatureFormat(bytes)
  const declared = formatFromExtension(name) ?? formatFromMime(mimeType)

  // An archive that is not a WordprocessingML package is never rendered. This is
  // what catches `.xlsx`, `.pptx` and plain ZIPs renamed to `.docx`.
  if (actual === 'zip') throw new ProcessingError('unsupported-format', VIEWER_TYPE_MISMATCH_MESSAGE)

  if (declared === null) {
    // Nothing in the name or the MIME says what this is. Only a binary signature
    // is strong enough evidence to route on its own, and only when the MIME — if
    // the browser reported one at all — does not contradict it.
    if (!isBinaryFormat(actual)) throw new ProcessingError('unsupported-format', VIEWER_UNSUPPORTED_MESSAGE)
    const byMime = formatFromMime(mimeType)
    if (byMime && kindOf(byMime) === 'binary' && byMime !== actual) {
      throw new ProcessingError('unsupported-format', VIEWER_TYPE_MISMATCH_MESSAGE)
    }
    return actual
  }

  // Text formats share one signature answer, so `txt` and `md` are interchangeable
  // at this layer: only the reader's choice of parser separates them.
  const expected: SignatureKind = kindOf(declared) === 'text' ? 'text' : declared
  if (actual !== expected) throw new ProcessingError('unsupported-format', VIEWER_TYPE_MISMATCH_MESSAGE)

  // A binary MIME that contradicts the declared format is a mismatch too, even
  // when the bytes happen to line up: `.txt` reporting `application/pdf` is not a
  // file this viewer should open.
  const byMime = formatFromMime(mimeType)
  if (byMime && kindOf(byMime) === 'binary' && byMime !== declared) {
    throw new ProcessingError('unsupported-format', VIEWER_TYPE_MISMATCH_MESSAGE)
  }

  return declared
}

/** `accept` attribute value for the picker, derived from the format list. */
export const VIEWER_ACCEPT = Object.keys(EXTENSION_FORMATS).map(extension => `.${extension}`).join(',')
