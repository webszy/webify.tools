import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { inspectPng } from '../png/inspect'
import { PNGDEER_MAX_BYTES, PNGDEER_MAX_PIXELS, PNGDEER_MAX_SIDE, pngdeerJpeg } from './constraints'

export { PNGDEER_MAX_BYTES, PNGDEER_MAX_PIXELS, PNGDEER_MAX_SIDE }

/** Check the budget before any pixel decoding or whole-file allocation. */
export function inspectPngdeerHeader(bytes: Uint8Array, size: number) {
  if (size > PNGDEER_MAX_BYTES) throw new ProcessingError('invalid-input', 'tooLarge')
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (bytes.length < 33 || signature.some((n, i) => bytes[i] !== n)) throw new ProcessingError('invalid-input', 'invalid')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) throw new ProcessingError('invalid-input', 'invalid')
  const width = view.getUint32(16)
  const height = view.getUint32(20)
  if (!width || !height) throw new ProcessingError('invalid-input', 'invalid')
  if (width > PNGDEER_MAX_SIDE || height > PNGDEER_MAX_SIDE || width * height > PNGDEER_MAX_PIXELS) throw new ProcessingError('invalid-input', 'tooLarge')
  return { width, height }
}

export function validatePngdeerBytes(bytes: Uint8Array) {
  inspectPngdeerHeader(bytes, bytes.byteLength)
  let info
  try { info = inspectPng(bytes) }
  catch { throw new ProcessingError('invalid-input', 'invalid') }
  if (info.isAnimated) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let frames = 0
    let controls = 0
    let sequence = 0
    let sawImage = false
    let frameHasData = false
    let frameUsesIdat = false
    const invalid = () => new ProcessingError('invalid-input', 'invalid')
    for (let offset = 8; offset < bytes.length;) {
      const length = view.getUint32(offset)
      const kind = view.getUint32(offset + 4)
      if (kind === 0x6163544c) {
        if (frames || sawImage || controls || length !== 8) throw invalid()
        frames = view.getUint32(offset + 8)
        if (!frames) throw new ProcessingError('invalid-input', 'invalid')
        assertImageBudget(info.width, info.height, bytes.length, frames)
      }
      if (kind === 0x6663544c) {
        if (!frames || (controls && !frameHasData) || length !== 26) throw invalid()
        if (view.getUint32(offset + 8) !== sequence++) throw invalid()
        const width = view.getUint32(offset + 12)
        const height = view.getUint32(offset + 16)
        const x = view.getUint32(offset + 20)
        const y = view.getUint32(offset + 24)
        // Bound every frame rectangle before the engine allocates its pixels.
        if (!width || !height || x + width > info.width || y + height > info.height) throw invalid()
        if (bytes[offset + 32]! > 2 || bytes[offset + 33]! > 1) throw invalid()
        frameUsesIdat = !sawImage
        if (frameUsesIdat && (x || y || width !== info.width || height !== info.height)) throw invalid()
        frameHasData = false
        controls++
      }
      if (kind === 0x49444154) {
        sawImage = true
        if (frameUsesIdat && length) frameHasData = true
      }
      if (kind === 0x66644154) {
        if (!sawImage || !controls || frameUsesIdat || length < 5) throw invalid()
        if (view.getUint32(offset + 8) !== sequence++) throw invalid()
        frameHasData = true
      }
      offset += length + 12
    }
    if (!frames || controls !== frames || !frameHasData) throw invalid()
  }
  return info
}

export async function checkPngdeerFile(file: File, signal?: AbortSignal) {
  throwIfProcessingAborted(signal)
  if (file.size > PNGDEER_MAX_BYTES) throw new ProcessingError('invalid-input', 'tooLarge')
  const bytes = new Uint8Array(await file.arrayBuffer())
  throwIfProcessingAborted(signal)
  return validatePngdeerImage(bytes)
}

/** JPEG SOF dimensions, without decoding pixels. Reject unsupported precision/components. */
export function inspectJpeg(bytes: Uint8Array) {
  const invalid = () => new ProcessingError('invalid-input', 'invalid')
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw invalid()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 2
  while (offset < bytes.length) {
    if (bytes[offset++] !== 255) throw invalid()
    while (bytes[offset] === 255) offset++
    const marker = bytes[offset++]
    if (marker === undefined || marker === 0xda || marker === 0xd9) break
    if (marker === 1 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 2 > bytes.length) throw invalid()
    const length = view.getUint16(offset)
    if (length < 2 || offset + length > bytes.length) throw invalid()
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8) throw invalid()
      const precision = bytes[offset + 2]
      const components = bytes[offset + 7]!
      if (length !== 8 + 3 * components) throw invalid()
      if (precision !== pngdeerJpeg.precision || !pngdeerJpeg.components.some(count => count === components)) throw new ProcessingError('unsupported-format', 'unsupportedJpeg')
      const height = view.getUint16(offset + 3)
      const width = view.getUint16(offset + 5)
      if (!width || !height) throw invalid()
      assertImageBudget(width, height, bytes.length)
      return { width, height, mimeType: 'image/jpeg' as const, isAnimated: false }
    }
    offset += length
  }
  throw invalid()
}

function assertImageBudget(width: number, height: number, size: number, frames = 1) {
  if (size > PNGDEER_MAX_BYTES || width > PNGDEER_MAX_SIDE || height > PNGDEER_MAX_SIDE || width * height * frames > PNGDEER_MAX_PIXELS) throw new ProcessingError('invalid-input', 'tooLarge')
}

export function validatePngdeerImage(bytes: Uint8Array) {
  if (bytes.byteLength > PNGDEER_MAX_BYTES) throw new ProcessingError('invalid-input', 'tooLarge')
  if (bytes[0] === 255 && bytes[1] === 216) return inspectJpeg(bytes)
  const info = validatePngdeerBytes(bytes)
  return { ...info, mimeType: 'image/png' as const }
}
