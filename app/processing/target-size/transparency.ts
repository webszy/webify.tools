import { throwIfProcessingAborted } from '../errors'
import type { ImageCompressionMimeType } from '../image-compression/types'

function text(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length))
}

export function webpMayContainTransparency(bytes: Uint8Array): boolean {
  if (bytes.length < 21 || text(bytes, 0, 4) !== 'RIFF' || text(bytes, 8, 4) !== 'WEBP') return false
  const kind = text(bytes, 12, 4)
  if (kind === 'VP8L') return true
  return kind === 'VP8X' && (bytes[20]! & 0x10) !== 0
}

// Return the offset of the next header when it falls outside this slice.
function scanPngChunks(bytes: Uint8Array, offset: number): boolean | number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset)
    const kind = text(bytes, offset + 4, 4)
    if (kind === 'tRNS') return true
    if (kind === 'IDAT' || kind === 'IEND') return false
    offset += 12 + length
  }
  return offset
}

export async function imageMayContainTransparency(file: Blob, mimeType: ImageCompressionMimeType, signal?: AbortSignal): Promise<boolean> {
  throwIfProcessingAborted(signal)
  if (mimeType === 'image/jpeg') return false
  const header = new Uint8Array(await file.slice(0, mimeType === 'image/webp' ? 32 : Math.min(file.size, 64 * 1024)).arrayBuffer())
  throwIfProcessingAborted(signal)
  if (mimeType === 'image/webp') return webpMayContainTransparency(header)
  if (header.length < 26 || text(header, 12, 4) !== 'IHDR') return false
  if (header[25] === 4 || header[25] === 6) return true
  let start = 0
  let scan = scanPngChunks(header, 8)
  while (typeof scan === 'number') {
    start += scan
    if (start + 8 > file.size) return false
    const bytes = new Uint8Array(await file.slice(start, start + 64 * 1024).arrayBuffer())
    throwIfProcessingAborted(signal)
    scan = scanPngChunks(bytes, 0)
  }
  return scan
}
