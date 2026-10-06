import { ProcessingError } from '../errors'
import type { ImageCompressionMimeType } from '../image-compression/types'

const text = (bytes: Uint8Array, offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length))
const invalid = () => new ProcessingError('invalid-input', 'Unable to read this image metadata.')

function pngExifChunk(exif: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(exif.length + 12)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, exif.length)
  chunk.set([101, 88, 73, 102], 4)
  chunk.set(exif, 8)
  let crc = 0xffffffff
  for (const byte of chunk.subarray(4, -4)) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  view.setUint32(chunk.length - 4, (crc ^ 0xffffffff) >>> 0)
  return chunk
}

// Retain only orientation from EXIF: removing it would rotate the displayed
// photo. The replacement TIFF contains no GPS, camera, author or timestamps.
function orientationExif(bytes: Uint8Array): Uint8Array | null {
  const prefix = text(bytes, 0, 6) === 'Exif\0\0' ? 6 : 0
  const tiff = bytes.subarray(prefix)
  if (tiff.length < 8) return null
  const little = text(tiff, 0, 2) === 'II'
  if (!little && text(tiff, 0, 2) !== 'MM') return null
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)
  if (view.getUint16(2, little) !== 42) return null
  const offset = view.getUint32(4, little)
  if (offset > tiff.length - 2) return null
  const count = view.getUint16(offset, little)
  for (let i = 0; i < count; i++) {
    const entry = offset + 2 + i * 12
    if (entry > tiff.length - 12) return null
    if (view.getUint16(entry, little) !== 0x112 || view.getUint16(entry + 2, little) !== 3 || view.getUint32(entry + 4, little) !== 1) continue
    const orientation = view.getUint16(entry + 8, little)
    if (orientation < 2 || orientation > 8) return null
    const output = new Uint8Array(prefix + 26)
    if (prefix) output.set(bytes.subarray(0, prefix))
    output.set([0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0, 0, 0, 0, 0], prefix)
    return output
  }
  return null
}

export function removeImageMetadata(bytes: Uint8Array, mimeType: ImageCompressionMimeType): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = []
  const keep = (part: Uint8Array) => parts.push(new Uint8Array(part))
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (mimeType === 'image/jpeg') {
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw invalid()
    keep(bytes.subarray(0, 2))
    let offset = 2
    while (offset < bytes.length) {
      const start = offset
      if (bytes[offset++] !== 0xff) throw invalid()
      while (bytes[offset] === 0xff) offset++
      const marker = bytes[offset++]
      if (marker == null) throw invalid()
      if (marker === 0xd9) { keep(bytes.subarray(start, offset)); return new Blob(parts, { type: mimeType }) }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { keep(bytes.subarray(start, offset)); continue }
      if (offset + 2 > bytes.length) throw invalid()
      const length = view.getUint16(offset)
      if (length < 2 || offset + length > bytes.length) throw invalid()
      const payload = bytes.subarray(offset + 2, offset + length)
      if (marker === 0xda) {
        offset += length
        while (offset < bytes.length) {
          if (bytes[offset] !== 0xff) { offset++; continue }
          let next = offset + 1
          while (bytes[next] === 0xff) next++
          const code = bytes[next]
          if (code === 0 || code != null && code >= 0xd0 && code <= 0xd7) { offset = next + 1; continue }
          break
        }
        keep(bytes.subarray(start, offset))
        continue
      }
      if (marker === 0xe1) {
        const exif = text(payload, 0, 6) === 'Exif\0\0' ? orientationExif(payload) : null
        if (exif) {
          const header = new Uint8Array([0xff, 0xe1, 0, exif.length + 2])
          keep(header); keep(exif)
        }
      }
      else if (!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe
        || marker === 0xee && text(payload, 0, 5) === 'Adobe'
        || marker === 0xe2 && text(payload, 0, 12) === 'ICC_PROFILE\0') keep(bytes.subarray(start, offset + length))
      offset += length
    }
    throw invalid()
  }
  if (mimeType === 'image/png') {
    if (text(bytes, 1, 3) !== 'PNG') throw invalid()
    keep(bytes.subarray(0, 8))
    const allowed = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'sRGB', 'iCCP', 'sBIT', 'bKGD'])
    let offset = 8
    while (offset + 12 <= bytes.length) {
      const length = view.getUint32(offset)
      const type = text(bytes, offset + 4, 4)
      const end = offset + length + 12
      if (end > bytes.length) throw invalid()
      if (allowed.has(type)) keep(bytes.subarray(offset, end))
      if (type === 'eXIf') {
        const exif = orientationExif(bytes.subarray(offset + 8, end - 4))
        if (exif) keep(pngExifChunk(exif))
      }
      offset = end
      if (type === 'IEND') return new Blob(parts, { type: mimeType })
    }
    throw invalid()
  }
  if (text(bytes, 0, 4) !== 'RIFF' || text(bytes, 8, 4) !== 'WEBP' || bytes.length < 12) throw invalid()
  let offset = 12
  let vp8x: Uint8Array | undefined
  let hasExif = false
  while (offset + 8 <= bytes.length) {
    const type = text(bytes, offset, 4)
    const length = view.getUint32(offset + 4, true)
    const end = offset + 8 + length + (length % 2)
    if (end > bytes.length) throw invalid()
    if (type === 'EXIF') {
      const exif = orientationExif(bytes.subarray(offset + 8, offset + 8 + length))
      if (exif) {
        const chunk = new Uint8Array(8 + exif.length + exif.length % 2)
        chunk.set([69, 88, 73, 70]); new DataView(chunk.buffer).setUint32(4, exif.length, true); chunk.set(exif, 8)
        keep(chunk); hasExif = true
      }
    }
    else if (['VP8X', 'VP8 ', 'VP8L', 'ALPH', 'ICCP'].includes(type)) {
      const chunk = new Uint8Array(bytes.subarray(offset, end))
      if (type === 'VP8X') {
        if (length !== 10) throw invalid()
        chunk[8] = chunk[8]! & ~0x0c
        vp8x = chunk
      }
      parts.push(chunk)
    }
    offset = end
  }
  if (offset !== bytes.length) throw invalid()
  if (hasExif && vp8x) vp8x[8] = vp8x[8]! | 0x08
  const header = new Uint8Array(bytes.subarray(0, 12))
  new DataView(header.buffer).setUint32(4, 4 + parts.reduce((size, part) => size + part.length, 0), true)
  return new Blob([header, ...parts], { type: mimeType })
}
