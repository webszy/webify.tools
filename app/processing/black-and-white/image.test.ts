import assert from 'node:assert/strict'
import test from 'node:test'
import { encode } from 'fast-png'
import { ProcessingError } from '../errors'
import {
  assertImageSize, blackAndWhiteFilename, BLACK_WHITE_MAX_BYTES,
  convertBlackAndWhitePixels, inspectBlackAndWhiteFile,
} from './image'

test('grayscale uses linear-light weighted luminance and preserves every alpha byte', () => {
  const pixels = new Uint8ClampedArray([
    255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 0,
    0, 0, 0, 42, 128, 128, 128, 254, 255, 255, 255, 255,
  ])
  convertBlackAndWhitePixels(pixels, 'grayscale', 128)
  assert.deepEqual([...pixels], [
    127, 127, 127, 255, 220, 220, 220, 128, 76, 76, 76, 0,
    0, 0, 0, 42, 128, 128, 128, 254, 255, 255, 255, 255,
  ])
})

test('binary threshold is inclusive, bounded and keeps transparent pixels transparent', () => {
  for (const threshold of [0, 128, 255, -1, 999, Number.NaN]) {
    const pixels = new Uint8ClampedArray([0, 0, 0, 0, 127, 127, 127, 64, 128, 128, 128, 128, 255, 255, 255, 255])
    convertBlackAndWhitePixels(pixels, 'binary', threshold)
    const cutoff = Number.isNaN(threshold) ? 128 : Math.min(255, Math.max(0, threshold))
    for (let i = 0; i < 4; i++) {
      const expected = [0, 127, 128, 255][i]! >= cutoff ? 255 : 0
      assert.deepEqual([...pixels.slice(i * 4, i * 4 + 3)], [expected, expected, expected])
      assert.equal(pixels[i * 4 + 3], [0, 64, 128, 255][i])
    }
  }
})

test('all neutral tones survive grayscale conversion exactly', () => {
  const pixels = Uint8ClampedArray.from(Array.from({ length: 256 }, (_, value) => [value, value, value, value]).flat())
  const before = pixels.slice()
  convertBlackAndWhitePixels(pixels, 'grayscale', 128)
  assert.deepEqual(pixels, before)
})

test('budget rejects unsafe dimensions and oversized bytes before decoding', async () => {
  assert.doesNotThrow(() => assertImageSize(4000, 4000))
  for (const [width, height] of [[8193, 1], [4001, 4000], [0, 1], [1, Number.NaN], [1.5, 2]]) {
    assert.throws(() => assertImageSize(width!, height!), ProcessingError)
  }
  const large = new File([new Uint8Array(BLACK_WHITE_MAX_BYTES + 1)], 'large.png', { type: 'image/png' })
  await assert.rejects(inspectBlackAndWhiteFile(large), /tooLarge/)
})

test('PNG signature, dimensions and MIME are checked independently of the filename', async () => {
  const png = new Uint8Array(encode({ width: 2, height: 1, channels: 4, data: new Uint8Array(8) }))
  const file = new File([png], 'unknown.bin')
  assert.deepEqual(await inspectBlackAndWhiteFile(file), { width: 2, height: 1, mimeType: 'image/png' })
  await assert.rejects(inspectBlackAndWhiteFile(new File([png], 'fake.jpg', { type: 'image/jpeg' })), /invalid/)
  await assert.rejects(inspectBlackAndWhiteFile(new File(['<svg onload="alert(1)"/>'], 'fake.png', { type: 'image/png' })), /invalid/)
  const huge = png.slice()
  new DataView(huge.buffer).setUint32(16, 100_000)
  await assert.rejects(inspectBlackAndWhiteFile(new File([huge], 'huge.png')), /tooLarge/)
})

test('JPEG SOF dimensions are checked without pixel decoding', async () => {
  const jpeg = new Uint8Array([255, 216, 255, 224, 0, 4, 0, 0, 255, 192, 0, 11, 8, 0, 24, 0, 32, 1, 1, 17, 0])
  assert.deepEqual(await inspectBlackAndWhiteFile(new File([jpeg], 'test.jpg')), { width: 32, height: 24, mimeType: 'image/jpeg' })
  jpeg[15] = 0xff
  await assert.rejects(inspectBlackAndWhiteFile(new File([jpeg], 'huge.jpg')), /tooLarge/)
})

test('WebP extended, lossless and lossy headers enforce the same pixel budget', async () => {
  for (const kind of ['VP8X', 'VP8L', 'VP8 ']) {
    const bytes = new Uint8Array(30)
    bytes.set(new TextEncoder().encode('RIFF'))
    bytes.set(new TextEncoder().encode(`WEBP${kind}`), 8)
    const view = new DataView(bytes.buffer)
    view.setUint32(4, 22, true)
    view.setUint32(16, 10, true)
    if (kind === 'VP8X') {
      bytes[24] = 31
      bytes[27] = 23
    }
    else if (kind === 'VP8L') {
      bytes[20] = 0x2f
      view.setUint32(21, 31 | (23 << 14), true)
    }
    else {
      bytes.set([0x9d, 1, 0x2a], 23)
      view.setUint16(26, 32, true)
      view.setUint16(28, 24, true)
    }
    assert.deepEqual(await inspectBlackAndWhiteFile(new File([bytes], 'test.webp')), { width: 32, height: 24, mimeType: 'image/webp' })
    if (kind === 'VP8X') {
      bytes[20] = 2
      await assert.rejects(inspectBlackAndWhiteFile(new File([bytes], 'animated.webp')), /animated/)
    }
  }
})

test('cancelled selection and malformed files fail without browser APIs', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(inspectBlackAndWhiteFile(new File(['bad'], 'bad.png'), controller.signal), error => error instanceof ProcessingError && error.code === 'cancelled')
  await assert.rejects(inspectBlackAndWhiteFile(new File([], 'empty.png')), /invalid/)
  await assert.rejects(inspectBlackAndWhiteFile(new File([new Uint8Array([255, 216, 255, 192])], 'bad.jpg')), /invalid/)
})

test('download names are sanitized and match the selected MIME extension', () => {
  assert.equal(blackAndWhiteFilename('photo.jpg', 'image/png'), 'photo-black-and-white.png')
  assert.equal(blackAndWhiteFilename('../a:<b>\u0000.webp', 'image/jpeg'), '_a__b__-black-and-white.jpg')
  assert.equal(blackAndWhiteFilename('.png', 'image/webp'), 'image-black-and-white.webp')
})
