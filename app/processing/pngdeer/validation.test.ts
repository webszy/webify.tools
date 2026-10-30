import assert from 'node:assert/strict'
import test from 'node:test'
import { pngCrc32 } from '../png/crc'
import { inspectPngdeerHeader, inspectJpeg, validatePngdeerBytes, PNGDEER_MAX_BYTES, validatePngdeerImage } from './validation'

const png = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'))
test('accept a structurally valid static transparent PNG', () => {
  const info = validatePngdeerBytes(png)
  assert.equal(info.width, 1)
  assert.equal(info.height, 1)
  assert.equal(info.hasAlphaChannel, true)
})
test('reject oversized input before decoding', () => {
  assert.throws(() => inspectPngdeerHeader(png, PNGDEER_MAX_BYTES + 1), /tooLarge/)
  const large = png.slice()
  new DataView(large.buffer).setUint32(16, 8193)
  assert.throws(() => inspectPngdeerHeader(large, large.length), /tooLarge/)
  new DataView(large.buffer).setUint32(16, 3000)
  new DataView(large.buffer).setUint32(20, 3000)
  assert.throws(() => inspectPngdeerHeader(large, large.length), /tooLarge/)
})
test('reject signatures, truncated chunks, corrupted CRCs and trailing bytes', () => {
  assert.throws(() => validatePngdeerBytes(new Uint8Array(40)), /invalid/)
  assert.throws(() => validatePngdeerBytes(png.slice(0, 40)), /invalid/)
  const corrupt = png.slice(); corrupt[40] = corrupt[40]! ^ 1
  assert.throws(() => validatePngdeerBytes(corrupt), /invalid/)
  assert.throws(() => validatePngdeerBytes(new Uint8Array([...png, 0])), /invalid/)
})
test('reject APNG with missing frame controls', () => {
  const chunk = new Uint8Array(20)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, 8)
  chunk.set(new TextEncoder().encode('acTL'), 4)
  view.setUint32(8, 1)
  view.setUint32(16, pngCrc32(chunk.subarray(4, 16)))
  assert.throws(() => validatePngdeerBytes(new Uint8Array([...png.slice(0, 33), ...chunk, ...png.slice(33)])), /invalid/)
})


test('recognize JPEG SOF dimensions and reject unsupported signatures', () => {
  const jpeg = new Uint8Array([255, 216, 255, 192, 0, 11, 8, 0, 32, 0, 64, 1, 1, 17, 0])
  assert.deepEqual(validatePngdeerImage(jpeg), { width: 64, height: 32, mimeType: 'image/jpeg', isAnimated: false })
  assert.throws(() => validatePngdeerImage(new TextEncoder().encode('RIFF webp')), /invalid/)
  assert.throws(() => validatePngdeerImage(jpeg.slice(0, 8)), /invalid/)
  const unsupported = jpeg.slice()
  unsupported[6] = 12
  assert.throws(() => inspectJpeg(unsupported), /unsupportedJpeg/)
  const cmyk = new Uint8Array([255, 216, 255, 192, 0, 20, 8, 0, 32, 0, 64, 4, 1, 17, 0, 2, 17, 0, 3, 17, 0, 4, 17, 0])
  assert.throws(() => inspectJpeg(cmyk), /unsupportedJpeg/)
  const mismatched = jpeg.slice()
  mismatched[11] = 3
  assert.throws(() => inspectJpeg(mismatched), /invalid/)
})


test('accept APNG frame controls and enforce aggregate frame budget', () => {
  function chunk(kind: string, data: Uint8Array) {
    const bytes = new Uint8Array(data.length + 12)
    const view = new DataView(bytes.buffer)
    view.setUint32(0, data.length)
    bytes.set(new TextEncoder().encode(kind), 4)
    bytes.set(data, 8)
    view.setUint32(data.length + 8, pngCrc32(bytes.subarray(4, data.length + 8)))
    return bytes
  }
  const actl = new Uint8Array(8)
  new DataView(actl.buffer).setUint32(0, 1)
  const fctl = new Uint8Array(26)
  new DataView(fctl.buffer).setUint32(4, 1)
  new DataView(fctl.buffer).setUint32(8, 1)
  const animation = () => new Uint8Array([...png.slice(0, 33), ...chunk('acTL', actl), ...chunk('fcTL', fctl), ...png.slice(33)])
  assert.equal(validatePngdeerImage(animation()).isAnimated, true)
  const frameView = new DataView(fctl.buffer)
  frameView.setUint32(4, 2)
  assert.throws(() => validatePngdeerImage(animation()), /invalid/, 'frame rectangle exceeds canvas')
  frameView.setUint32(4, 1)
  frameView.setUint32(0, 1)
  assert.throws(() => validatePngdeerImage(animation()), /invalid/, 'frame sequence must begin at zero')
  frameView.setUint32(0, 0)
  fctl[25] = 2
  assert.throws(() => validatePngdeerImage(animation()), /invalid/, 'invalid blend operation')
  fctl[25] = 0
  new DataView(actl.buffer).setUint32(0, 4_000_001)
  assert.throws(() => validatePngdeerImage(animation()), /tooLarge/)
})
