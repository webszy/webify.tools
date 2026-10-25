import { ProcessingError } from '../errors'
import { VIEWER_NO_CONTENT_MESSAGE } from './messages'

/**
 * TXT → plain text.
 *
 * This is the only format that can be made absolutely safe, and the reason is
 * structural rather than a matter of filtering: the result is a JavaScript string
 * and the page binds it with text interpolation. No element is ever created to
 * interpret the content, so a text file containing
 *
 *     <script>alert(1)</script>
 *     <img src=x onerror=alert(1)>
 *
 * displays those exact characters and nothing else. There is no markup stage to
 * sanitize because there is no markup stage at all.
 */

/**
 * A preview is capped so a multi-megabyte text file cannot lock up the tab.
 * The cap is on characters, not bytes, because that is what the DOM pays for.
 */
export const VIEWER_TEXT_PREVIEW_LIMIT = 200_000

const UTF8_BOM = [0xef, 0xbb, 0xbf]
const UTF16LE_BOM = [0xff, 0xfe]
const UTF16BE_BOM = [0xfe, 0xff]

function matchesAt(bytes: Uint8Array, offset: number, signature: readonly number[]): boolean {
  if (offset + signature.length > bytes.length) return false
  return signature.every((byte, index) => bytes[offset + index] === byte)
}

function decode(label: string, bytes: Uint8Array): string {
  try {
    return new TextDecoder(label, { fatal: false }).decode(bytes)
  }
  catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  }
}

/**
 * Decode text with BOM awareness.
 *
 * A byte-order mark is the file telling us how it is encoded, so it is honoured;
 * without one, UTF-8 is the fallback. There is no encoding sniffing beyond that:
 * a guess about encoding is still a guess, and the reader gets replacement
 * characters rather than a silently wrong document.
 */
export function decodeTextBytes(bytes: Uint8Array): string {
  if (matchesAt(bytes, 0, UTF16LE_BOM)) return decode('utf-16le', bytes.subarray(2))
  if (matchesAt(bytes, 0, UTF16BE_BOM)) return decode('utf-16be', bytes.subarray(2))
  if (matchesAt(bytes, 0, UTF8_BOM)) return decode('utf-8', bytes.subarray(3))
  return decode('utf-8', bytes)
}

/** Control characters other than tab and newline carry no meaning in a preview. */
// eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
const DISPLAY_CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g

export interface TextPreview {
  text: string
  truncated: boolean
}

export function parsePlainText(bytes: Uint8Array): TextPreview {
  const normalized = decodeTextBytes(bytes)
    .replace(/\r\n?/g, '\n')
    .replace(DISPLAY_CONTROLS, '')

  if (!normalized.trim()) throw new ProcessingError('invalid-input', VIEWER_NO_CONTENT_MESSAGE)

  return normalized.length > VIEWER_TEXT_PREVIEW_LIMIT
    ? { text: normalized.slice(0, VIEWER_TEXT_PREVIEW_LIMIT), truncated: true }
    : { text: normalized, truncated: false }
}
