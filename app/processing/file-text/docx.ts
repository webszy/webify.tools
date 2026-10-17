import { ProcessingError } from '../errors'
import { DOCX_NO_TEXT_MESSAGE, DOCX_PASSWORD_MESSAGE, DOCX_UNREADABLE_MESSAGE } from './messages'

/**
 * `.docx` → plain text with Mammoth's raw-text extraction.
 *
 * Mammoth keeps paragraphs, headings, list items, table cell text and links as
 * text, and drops fonts, colours, sizes and layout, which is exactly what a word
 * count needs. The output is handed to `analyzeText()`; nothing is counted here.
 */

/** A `.docx` is a ZIP archive; an encrypted Office file is an OLE2 container. */
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04]
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0]

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return bytes.length >= signature.length && signature.every((byte, index) => bytes[index] === byte)
}

/** A standalone `ArrayBuffer` for Mammoth, without copying the whole file twice. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer as ArrayBuffer
    : (bytes.buffer as ArrayBuffer).slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

export async function extractDocxText(bytes: Uint8Array): Promise<string> {
  if (!bytes.length) throw new ProcessingError('invalid-input', DOCX_UNREADABLE_MESSAGE)
  if (startsWith(bytes, OLE_SIGNATURE)) throw new ProcessingError('unsupported-format', DOCX_PASSWORD_MESSAGE)
  if (!startsWith(bytes, ZIP_SIGNATURE)) throw new ProcessingError('invalid-input', DOCX_UNREADABLE_MESSAGE)

  const mammoth = await import('mammoth/mammoth.browser.js')
  try {
    const result = await mammoth.default.extractRawText({ arrayBuffer: toArrayBuffer(bytes) })
    const text = result.value ?? ''
    if (!text.trim()) throw new ProcessingError('invalid-input', DOCX_NO_TEXT_MESSAGE)
    return text
  }
  catch (cause) {
    if (cause instanceof ProcessingError) throw cause
    throw new ProcessingError('invalid-input', DOCX_UNREADABLE_MESSAGE, { cause })
  }
}
