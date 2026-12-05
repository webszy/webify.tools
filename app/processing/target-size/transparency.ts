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

export function pngMayContainTransparency(bytes: Uint8Array): boolean {
  if (bytes.length < 26 || text(bytes, 12, 4) !== 'IHDR') return false
  const colorType = bytes[25]!
  if (colorType === 4 || colorType === 6) return true
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 8
  while (offset + 8 <= bytes.length) {
    const length = view.getUint32(offset)
    const kind = text(bytes, offset + 4, 4)
    if (kind === 'tRNS') return true
    if (kind === 'IDAT' || kind === 'IEND') return false
    const next = offset + 12 + length
    if (next <= offset) return false
    offset = next
  }
  return false
}

export async function imageMayContainTransparency(file: Blob, mimeType: ImageCompressionMimeType, signal?: AbortSignal): Promise<boolean> {
  throwIfProcessingAborted(signal)
  if (mimeType === 'image/jpeg') return false
  const header = new Uint8Array(await file.slice(0, mimeType === 'image/webp' ? 32 : Math.min(file.size, 64 * 1024)).arrayBuffer())
  throwIfProcessingAborted(signal)
  if (mimeType === 'image/webp') return webpMayContainTransparency(header)
  if (pngMayContainTransparency(header)) return true
  if (file.size <= header.length) return false
  const rest = new Uint8Array(await file.arrayBuffer())
  throwIfProcessingAborted(signal)
  return pngMayContainTransparency(rest)
}
