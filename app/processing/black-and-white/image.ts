import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { compressedImageFilename, detectImageFormat, inspectPng } from '../image-compression/image'
import type { ImageCompressionMimeType } from '../image-compression/types'
import { BLACK_WHITE_MAX_BYTES, BLACK_WHITE_MAX_PIXELS, BLACK_WHITE_MAX_SIDE, BLACK_WHITE_THRESHOLD } from './constraints'

export * from './constraints'

export type BlackAndWhiteMode = 'grayscale' | 'binary'

export interface BlackAndWhiteInput {
  file: File
  mode: BlackAndWhiteMode
  threshold: number
  mimeType: ImageCompressionMimeType
  preview: boolean
  includeOriginal?: boolean
}

export interface BlackAndWhiteResult {
  blob: Blob
  original?: Blob
  width: number
  height: number
  sourceWidth: number
  sourceHeight: number
  mimeType: ImageCompressionMimeType
}

function invalid(): never {
  throw new ProcessingError('invalid-input', 'invalid')
}

export function assertImageSize(width: number, height: number) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) invalid()
  if (width > BLACK_WHITE_MAX_SIDE || height > BLACK_WHITE_MAX_SIDE || width * height > BLACK_WHITE_MAX_PIXELS) {
    throw new ProcessingError('invalid-input', 'tooLarge')
  }
}

/** Inspect compressed headers before any decoder can allocate a pixel surface. */
export async function inspectBlackAndWhiteFile(file: File, signal?: AbortSignal) {
  throwIfProcessingAborted(signal)
  if (file.size > BLACK_WHITE_MAX_BYTES) throw new ProcessingError('invalid-input', 'tooLarge')
  if (!file.size) invalid()
  const bytes = new Uint8Array(await file.arrayBuffer())
  throwIfProcessingAborted(signal)
  const mimeType = detectImageFormat(bytes)
  if (!mimeType || (file.type && file.type.toLowerCase() !== mimeType)) invalid()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width = 0
  let height = 0
  if (mimeType === 'image/png') {
    if (bytes.length < 33) invalid()
    width = view.getUint32(16)
    height = view.getUint32(20)
    assertImageSize(width, height)
    if (inspectPng(bytes).animated) throw new ProcessingError('unsupported-format', 'animated')
  }
  else if (mimeType === 'image/jpeg') {
    let offset = 2
    while (offset < bytes.length) {
      if (bytes[offset++] !== 255) invalid()
      while (bytes[offset] === 255) offset++
      const marker = bytes[offset++]
      if (marker === undefined || marker === 0xda || marker === 0xd9) break
      if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue
      if (offset + 2 > bytes.length) invalid()
      const length = view.getUint16(offset)
      if (length < 2 || offset + length > bytes.length) invalid()
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8) invalid()
        height = view.getUint16(offset + 3)
        width = view.getUint16(offset + 5)
        break
      }
      offset += length
    }
  }
  else {
    if (bytes.length < 30 || view.getUint32(4, true) + 8 !== bytes.length) invalid()
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const kind = String.fromCharCode(...bytes.subarray(offset, offset + 4))
      const length = view.getUint32(offset + 4, true)
      const start = offset + 8
      if (start + length > bytes.length) invalid()
      if (kind === 'ANIM' || kind === 'ANMF' || (kind === 'VP8X' && (bytes[start]! & 2))) {
        throw new ProcessingError('unsupported-format', 'animated')
      }
      if (kind === 'VP8X' && length >= 10) {
        width = 1 + bytes[start + 4]! + (bytes[start + 5]! << 8) + (bytes[start + 6]! << 16)
        height = 1 + bytes[start + 7]! + (bytes[start + 8]! << 8) + (bytes[start + 9]! << 16)
      }
      if (kind === 'VP8 ' && length >= 10 && !width) {
        width = view.getUint16(start + 6, true) & 0x3fff
        height = view.getUint16(start + 8, true) & 0x3fff
      }
      if (kind === 'VP8L' && length >= 5 && !width) {
        const bits = view.getUint32(start + 1, true)
        width = (bits & 0x3fff) + 1
        height = ((bits >>> 14) & 0x3fff) + 1
      }
      offset = start + length + (length % 2)
    }
  }
  assertImageSize(width, height)
  return { width, height, mimeType }
}

const linearSrgb = Float64Array.from({ length: 256 }, (_, value) => {
  const channel = value / 255
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
})

/** Rec. 709 luminance in linear sRGB, encoded back to an 8-bit gray value. */
export function convertBlackAndWhitePixels(data: Uint8ClampedArray, mode: BlackAndWhiteMode, threshold: number) {
  const { max, min, default: initial } = BLACK_WHITE_THRESHOLD
  const cutoff = Math.min(max, Math.max(min, Number.isFinite(threshold) ? Math.round(threshold) : initial))
  for (let offset = 0; offset < data.length; offset += 4) {
    const luminance = 0.2126 * linearSrgb[data[offset]!]! + 0.7152 * linearSrgb[data[offset + 1]!]! + 0.0722 * linearSrgb[data[offset + 2]!]!
    const gray = Math.round(255 * (luminance <= 0.0031308 ? 12.92 * luminance : 1.055 * luminance ** (1 / 2.4) - 0.055))
    const value = mode === 'binary' ? (gray >= cutoff ? 255 : 0) : gray
    data[offset] = value
    data[offset + 1] = value
    data[offset + 2] = value
  }
}

export function blackAndWhiteFilename(name: string, mimeType: ImageCompressionMimeType) {
  return compressedImageFilename(name, mimeType).replace(/-compressed\.(jpg|png|webp)$/, '-black-and-white.$1')
}

export function blackAndWhiteError(cause: unknown): string {
  if (cause instanceof ProcessingError && ['invalid', 'tooLarge', 'animated', 'unsupported', 'encode', 'failed'].includes(cause.message)) return cause.message
  if (cause instanceof ProcessingError && cause.code === 'invalid-input') return 'invalid'
  if (cause instanceof Error && /memory|allocation|canvas.*size|RangeError|QuotaExceeded|IndexSize/i.test(`${cause.name} ${cause.message}`)) return 'tooLarge'
  return 'failed'
}
