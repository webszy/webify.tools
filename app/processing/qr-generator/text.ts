import { QR_TEXT_FILE_MAX_BYTES } from './limits'

export { QR_TEXT_FILE_MAX_BYTES }

export async function readQrTextFile(file: File): Promise<string> {
  if (!/\.txt$/i.test(file.name) || file.size > QR_TEXT_FILE_MAX_BYTES) {
    throw new Error('Expected a TXT file within the size limit')
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.some(byte => (byte < 32 && byte !== 9 && byte !== 10 && byte !== 13) || byte === 127)) {
    throw new Error('The file contains binary data')
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (text.startsWith('%PDF-')) throw new Error('The file contains a PDF header')
  return text
}

export function textareaValue(source: string): string {
  return source.replace(/\r\n?/g, '\n')
}

export function sourceOffset(source: string, displayOffset: number): number {
  let offset = 0
  for (let index = 0; index < displayOffset; index++, offset++) {
    if (source[offset] === '\r' && source[offset + 1] === '\n') offset++
  }
  return offset
}

export function applyTextareaEdit(source: string, edited: string): string {
  if (!source.includes('\r')) return edited
  const displayed = textareaValue(source)
  let start = 0
  let oldEnd = displayed.length
  let newEnd = edited.length

  while (start < oldEnd && start < newEnd && displayed[start] === edited[start]) start++
  while (oldEnd > start && newEnd > start && displayed[oldEnd - 1] === edited[newEnd - 1]) {
    oldEnd--
    newEnd--
  }
  return source.slice(0, sourceOffset(source, start)) + edited.slice(start, newEnd) + source.slice(sourceOffset(source, oldEnd))
}
