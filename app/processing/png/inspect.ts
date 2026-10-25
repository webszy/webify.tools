import { pngCrc32 } from './crc'
import { PngError } from './errors'
import type { PngInfo } from './types'

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const MAX_CHUNK_LENGTH = 0x7fffffff

function chunkName(bytes: Uint8Array, offset: number) {
  return String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!)
}

function isCritical(type: string) {
  const first = type.charCodeAt(0)
  return first >= 65 && first <= 90
}

function validCombination(colorType: number, bitDepth: number) {
  if (colorType === 0) return [1, 2, 4, 8, 16].includes(bitDepth)
  if (colorType === 2 || colorType === 4 || colorType === 6) return bitDepth === 8 || bitDepth === 16
  if (colorType === 3) return [1, 2, 4, 8].includes(bitDepth)
  return false
}

/**
 * Read PNG structure from chunk headers. Transparency is detected from the
 * chunk type field, never by searching the file for the letters "tRNS".
 */
export function inspectPng(bytes: Uint8Array): PngInfo {
  if (!(bytes instanceof Uint8Array) || bytes.length < SIGNATURE.length || SIGNATURE.some((byte, index) => bytes[index] !== byte)) {
    throw new PngError('invalid-signature', 'This file is not a PNG.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = -1
  let sawHeader = false
  let sawPalette = false
  let sawImage = false
  let imageEnded = false
  let imageBytes = 0
  let hasTransparencyChunk = false
  let isAnimated = false

  while (offset < bytes.length) {
    if (bytes.length - offset < 8) throw new PngError('truncated', 'The PNG ended before a chunk was complete.')
    const length = view.getUint32(offset)
    if (length > MAX_CHUNK_LENGTH || length > bytes.length - offset - 12) {
      throw new PngError('bad-chunk-length', 'A PNG chunk length points outside the file.')
    }
    const type = chunkName(bytes, offset + 4)
    if (!/^[A-Za-z]{4}$/.test(type)) throw new PngError('unsupported', 'A PNG chunk type is invalid.')
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const expectedCrc = view.getUint32(dataEnd)
    if (pngCrc32(bytes.subarray(offset + 4, dataEnd)) !== expectedCrc) {
      throw new PngError('bad-crc', 'A PNG chunk checksum does not match its data.')
    }
    if (!sawHeader && type !== 'IHDR') throw new PngError('missing-ihdr', 'The PNG is missing its header.')

    if (type === 'IHDR') {
      if (sawHeader || length !== 13) throw new PngError('unsupported', 'The PNG header is invalid.')
      width = view.getUint32(dataStart)
      height = view.getUint32(dataStart + 4)
      bitDepth = bytes[dataStart + 8]!
      colorType = bytes[dataStart + 9]!
      const compression = bytes[dataStart + 10]!
      const filter = bytes[dataStart + 11]!
      const interlace = bytes[dataStart + 12]!
      if (!width || !height || width > MAX_CHUNK_LENGTH || height > MAX_CHUNK_LENGTH || !Number.isSafeInteger(width * height)) {
        throw new PngError('bad-dimensions', 'The PNG width or height is invalid.')
      }
      if (compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1) || !validCombination(colorType, bitDepth)) {
        throw new PngError('unsupported', 'This PNG uses an unsupported header.')
      }
      sawHeader = true
    } else if (type === 'PLTE') {
      if (sawImage || sawPalette || length === 0 || length % 3 !== 0 || length > 256 * 3) {
        throw new PngError('unsupported', 'The PNG palette is invalid.')
      }
      sawPalette = true
    } else if (type === 'tRNS') {
      if (hasTransparencyChunk || sawImage || length === 0) throw new PngError('unsupported', 'The PNG transparency chunk is invalid.')
      hasTransparencyChunk = true
    } else if (type === 'IDAT') {
      if (imageEnded) throw new PngError('unsupported', 'PNG image data is split by another chunk.')
      if (colorType === 3 && !sawPalette) throw new PngError('unsupported', 'The indexed PNG is missing its palette.')
      imageBytes += length
      sawImage = true
    } else if (type === 'acTL' || type === 'fcTL' || type === 'fdAT') {
      isAnimated = true
      if (sawImage) imageEnded = true
    } else if (type === 'IEND') {
      if (length !== 0 || !imageBytes) throw new PngError('truncated', 'The PNG does not contain a complete image.')
      if (offset + 12 !== bytes.length) throw new PngError('trailing', 'The PNG continues after its end chunk.')
      return {
        width,
        height,
        bitDepth,
        colorType,
        hasAlphaChannel: colorType === 4 || colorType === 6,
        hasTransparencyChunk,
        isAnimated,
      }
    } else if (isCritical(type)) {
      throw new PngError('unsupported', 'The PNG contains an unsupported critical chunk.')
    } else if (sawImage) {
      imageEnded = true
    }

    offset = dataEnd + 4
  }

  throw new PngError('truncated', 'The PNG is missing its end chunk.')
}
