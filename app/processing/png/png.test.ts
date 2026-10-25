import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { inflateSync } from 'node:zlib'
import { decode } from 'fast-png'
import { pngCrc32 } from './crc'
import { encodeRgbPng } from './encode-rgb'
import { PngError } from './errors'
import { inspectPng } from './inspect'
import { PNG_MAX_DIMENSION, opaquePngFilename } from './limits'
import { rgbaToRgb } from './composite'
import { validateRgbPng } from './validate-rgb'

const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

function join(...parts: Uint8Array[]) {
  const length = parts.reduce((sum, part) => sum + part.length, 0)
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}

function chunk(type: string, data: Uint8Array) {
  const bytes = new Uint8Array(12 + data.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set([type.charCodeAt(0)!, type.charCodeAt(1)!, type.charCodeAt(2)!, type.charCodeAt(3)!], 4)
  bytes.set(data, 8)
  view.setUint32(8 + data.length, pngCrc32(bytes.subarray(4, 8 + data.length)))
  return bytes
}

function ihdr(width: number, height: number, bitDepth: number, colorType: number) {
  const data = new Uint8Array(13)
  const view = new DataView(data.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  data[8] = bitDepth
  data[9] = colorType
  return chunk('IHDR', data)
}

function png(header: Uint8Array, ...parts: Uint8Array[]) {
  return join(signature, header, ...parts, chunk('IDAT', new Uint8Array([1, 2, 3])), chunk('IEND', new Uint8Array()))
}

function paeth(left: number, up: number, upperLeft: number) {
  const estimate = left + up - upperLeft
  const leftDistance = Math.abs(estimate - left)
  const upDistance = Math.abs(estimate - up)
  const upperLeftDistance = Math.abs(estimate - upperLeft)
  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance) return left
  return upDistance <= upperLeftDistance ? up : upperLeft
}

function decodeRgbIndependently(bytes: Uint8Array) {
  const info = inspectPng(bytes)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const compressed: Uint8Array[] = []
  let offset = 8
  while (offset < bytes.length) {
    const length = view.getUint32(offset)
    const type = String.fromCharCode(bytes[offset + 4]!, bytes[offset + 5]!, bytes[offset + 6]!, bytes[offset + 7]!)
    if (type === 'IDAT') compressed.push(bytes.subarray(offset + 8, offset + 8 + length))
    if (type === 'IEND') break
    offset += length + 12
  }
  const inflated = inflateSync(Buffer.concat(compressed))
  const stride = info.width * 3
  const pixels = new Uint8Array(info.width * info.height * 3)
  let input = 0
  let previous = new Uint8Array(stride)
  for (let y = 0; y < info.height; y += 1) {
    const filter = inflated[input]!
    input += 1
    const current = new Uint8Array(stride)
    for (let index = 0; index < stride; index += 1) {
      const raw = inflated[input + index]!
      const left = index >= 3 ? current[index - 3]! : 0
      const up = previous[index]!
      const upperLeft = index >= 3 ? previous[index - 3]! : 0
      if (filter === 0) current[index] = raw
      else if (filter === 1) current[index] = (raw + left) & 255
      else if (filter === 2) current[index] = (raw + up) & 255
      else if (filter === 3) current[index] = (raw + Math.floor((left + up) / 2)) & 255
      else if (filter === 4) current[index] = (raw + paeth(left, up, upperLeft)) & 255
      else throw new Error(`unknown filter ${filter}`)
    }
    pixels.set(current, y * stride)
    previous = current
    input += stride
  }
  assert.equal(input, inflated.length)
  return { width: info.width, height: info.height, data: pixels }
}

test('inspects color type, alpha, tRNS and animation from chunk structure', () => {
  assert.equal(inspectPng(png(ihdr(4, 2, 8, 6))).hasAlphaChannel, true)
  assert.equal(inspectPng(png(ihdr(4, 2, 8, 6))).colorType, 6)
  const rgb = inspectPng(png(ihdr(8, 8, 8, 2)))
  assert.equal(rgb.colorType, 2)
  assert.equal(rgb.hasAlphaChannel, false)
  assert.equal(rgb.hasTransparencyChunk, false)
  assert.deepEqual(inspectPng(png(ihdr(3, 5, 8, 4))), { width: 3, height: 5, bitDepth: 8, colorType: 4, hasAlphaChannel: true, hasTransparencyChunk: false, isAnimated: false })

  const indexed = png(ihdr(1, 1, 8, 3), chunk('PLTE', new Uint8Array([10, 20, 30])), chunk('tRNS', new Uint8Array([0])))
  assert.equal(inspectPng(indexed).hasAlphaChannel, false)
  assert.equal(inspectPng(indexed).hasTransparencyChunk, true)
  const opaqueIndexed = png(ihdr(1, 1, 4, 3), chunk('PLTE', new Uint8Array([1, 2, 3, 4, 5, 6])))
  assert.equal(inspectPng(opaqueIndexed).hasTransparencyChunk, false)

  const transparentRgb = png(ihdr(2, 2, 8, 2), chunk('tRNS', new Uint8Array([0, 255, 0, 0, 0, 0])))
  assert.equal(inspectPng(transparentRgb).colorType, 2)
  assert.equal(inspectPng(transparentRgb).hasTransparencyChunk, true)
  assert.equal(validateRgbPng(transparentRgb).valid, false)
  assert.ok(validateRgbPng(transparentRgb).errors.includes('transparency'))

  const hiddenText = png(ihdr(2, 2, 8, 2), chunk('IDAT', new Uint8Array([116, 82, 78, 83])))
  assert.equal(inspectPng(hiddenText).hasTransparencyChunk, false)
})

test('rejects malformed PNG structures', () => {
  assert.throws(() => inspectPng(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])), (error: PngError) => error.code === 'invalid-signature')
  assert.throws(() => inspectPng(join(signature, chunk('IDAT', new Uint8Array([1])), chunk('IEND', new Uint8Array()))), (error: PngError) => error.code === 'missing-ihdr')
  const badLength = join(signature, new Uint8Array([255, 255, 255, 255, 73, 72, 68, 82]))
  assert.throws(() => inspectPng(badLength), (error: PngError) => error.code === 'bad-chunk-length')
  assert.throws(() => inspectPng(join(signature, ihdr(1, 1, 8, 2))), (error: PngError) => error.code === 'truncated')
  assert.throws(() => inspectPng(png(ihdr(0, 4, 8, 2))), (error: PngError) => error.code === 'bad-dimensions')
  const broken = png(ihdr(1, 1, 8, 2))
  const flipped = broken[20] ?? 0
  broken[20] = flipped ^ 0xff
  assert.throws(() => inspectPng(broken), (error: PngError) => error.code === 'bad-crc')
  const animated = png(ihdr(1, 1, 8, 6), chunk('acTL', new Uint8Array([0, 0, 0, 2, 0, 0, 0, 0])))
  assert.equal(inspectPng(animated).isAnimated, true)
})

test('encodes exact 8-bit RGB pixels and an independent decoder reads them back', () => {
  const data = new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255])
  const encoded = encodeRgbPng({ width: 2, height: 2, data })
  const validation = validateRgbPng(encoded, { width: 2, height: 2 })
  assert.equal(validation.valid, true)
  assert.equal(validation.bitDepth, 8)
  assert.equal(validation.colorType, 2)
  assert.equal(validation.hasTransparency, false)
  assert.deepEqual(decode(encoded).data, data)
  assert.deepEqual(decodeRgbIndependently(encoded).data, data)
  assert.equal(validateRgbPng(encoded, { width: 1, height: 1 }).errors.includes('dimensions'), true)
})

test('rejects RGB input that cannot be encoded honestly', () => {
  const fraction = 3 / 2
  const plain = [255, 0, 0]
  assert.throws(() => encodeRgbPng({ width: 1, height: 1, data: new Uint8Array([1, 2, 3, 4]) }), error => error instanceof PngError && error.code === 'invalid-rgb')
  assert.throws(() => encodeRgbPng({ width: 0, height: 1, data: new Uint8Array() }), error => error instanceof PngError && error.code === 'invalid-rgb')
  assert.throws(() => encodeRgbPng({ width: 1, height: fraction, data: new Uint8Array(3) }), error => error instanceof PngError && error.code === 'invalid-rgb')
  assert.throws(() => encodeRgbPng({ width: 1, height: 1, data: Object(plain) }), error => error instanceof PngError && error.code === 'invalid-rgb')
  assert.throws(() => encodeRgbPng({ width: PNG_MAX_DIMENSION + 1, height: 1, data: new Uint8Array(3) }), error => error instanceof PngError && error.code === 'too-large')
  assert.equal(opaquePngFilename('app-icon.png'), 'app-icon-no-alpha.png')
})

test('RGB validation rejects alpha, tRNS, 16-bit, corrupt and truncated files', () => {
  const rgba = validateRgbPng(png(ihdr(4, 4, 8, 6)))
  assert.equal(rgba.valid, false)
  assert.ok(rgba.errors.includes('color-type'))
  assert.equal(validateRgbPng(png(ihdr(2, 2, 16, 2))).errors.includes('bit-depth'), true)
  const opaque = encodeRgbPng({ width: 1, height: 1, data: new Uint8Array([9, 8, 7]) })
  assert.equal(validateRgbPng(opaque).valid, true)
  assert.equal(validateRgbPng(new Uint8Array([137, 80, 78, 71])).valid, false)
  assert.equal(validateRgbPng(opaque.subarray(0, opaque.length - 5)).valid, false)
  const library = decode(opaque)
  assert.equal(library.channels, 3)
  assert.deepEqual(library.data, new Uint8Array([9, 8, 7]))
})

test('channel conversion keeps RGB order and drops alpha without blending', () => {
  assert.deepEqual(rgbaToRgb(new Uint8Array([255, 0, 0, 0, 0, 255, 0, 128]), 1, 2), new Uint8Array([255, 0, 0, 0, 255, 0]))
  assert.throws(() => rgbaToRgb(new Uint8Array(3), 1, 1), (error: PngError) => error.code === 'invalid-rgb')
})

test('the RGB path does not export a canvas blob', () => {
  const sources = ['encode-rgb.ts', 'validate-rgb.ts', 'composite.ts', 'inspect.ts'].map(name => readFileSync(new URL(`./${name}`, import.meta.url), 'utf8')).join('\n')
    + readFileSync(new URL('../../pages/image-tools/app-icon-alpha-remover.vue', import.meta.url), 'utf8')
  assert.doesNotMatch(sources, /toDataURL|toBlob/)
})
