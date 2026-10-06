import assert from 'node:assert/strict'
import test from 'node:test'
import { positiveInteger, proportionalDimension } from './dimensions'
import { removeImageMetadata } from './metadata'
import { validateCompressionImage } from '../image-compression/image'

const join = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts))
function chunk(type: string, payload: Uint8Array) {
  const result = Buffer.alloc(payload.length + 12)
  result.writeUInt32BE(payload.length)
  result.write(type, 4)
  result.set(payload, 8)
  return result
}
function png(...extra: Uint8Array[]) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(4); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 6
  return join(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), ...extra, chunk('IDAT', new Uint8Array([1, 2, 3])), chunk('IEND', new Uint8Array()))
}
function jpegSegment(marker: number, data: Uint8Array) {
  const header = Buffer.alloc(4)
  header[0] = 255; header[1] = marker; header.writeUInt16BE(data.length + 2, 2)
  return join(header, data)
}
const exif = join(new Uint8Array([73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0]), Buffer.from('private GPS and camera'))

test('dimension input preserves scientific notation and rejects fractions, blanks and unsafe integers', () => {
  assert.equal(positiveInteger('1e3'), 1000)
  assert.equal(positiveInteger('1.5'), null)
  for (const value of ['', ' ', '0', '-1', 'Infinity', '9007199254740992']) assert.equal(positiveInteger(value), null)
})
test('locked dimensions never retain the previous dimension when rounding below one pixel', () => {
  assert.equal(proportionalDimension(1, 1 / 4), 1)
  assert.equal(proportionalDimension(1, 4), 4)
  assert.equal(proportionalDimension(1000, 1 / 4), 250)
  assert.equal(proportionalDimension(Number.MAX_SAFE_INTEGER, 4), null)
})
test('content validation accepts an actual PNG when File.type is empty', async () => {
  const file = new File([png()], 'photo.png')
  assert.equal(await validateCompressionImage(file), 'image/png')
  await assert.rejects(validateCompressionImage(new File(['not a PNG'], 'photo.png')))
})
test('PNG cleaning drops private text and preserves pixel and transparency chunks byte for byte', async () => {
  const alpha = chunk('tRNS', new Uint8Array([0, 255]))
  const output = new Uint8Array(await removeImageMetadata(png(alpha, chunk('tEXt', Buffer.from('Comment\0GPS private'))), 'image/png').arrayBuffer())
  assert.deepEqual(output, png(alpha))
})
test('PNG EXIF cleaning keeps only orientation and writes a valid chunk CRC', async () => {
  const output = Buffer.from(await removeImageMetadata(png(chunk('eXIf', exif)), 'image/png').arrayBuffer())
  const start = output.indexOf('eXIf') - 4
  const size = output.readUInt32BE(start)
  assert.equal(size, 26)
  assert.equal(output[start + 8 + 18], 6)
  assert.equal(output.includes('private'), false)
  let crc = 0xffffffff
  for (const byte of output.subarray(start + 4, start + 8 + size)) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  assert.equal(output.readUInt32BE(start + 8 + size), (crc ^ 0xffffffff) >>> 0)
})
test('JPEG cleaning removes metadata before and between scans and preserves entropy bytes', async () => {
  const scan = join(jpegSegment(0xda, new Uint8Array([1, 2])), new Uint8Array([4, 255, 0, 5, 255, 208, 6]))
  const image = join(new Uint8Array([255, 216]), jpegSegment(0xfe, Buffer.from('private')), scan, jpegSegment(0xe1, Buffer.from('private')), new Uint8Array([255, 217]))
  const output = new Uint8Array(await removeImageMetadata(image, 'image/jpeg').arrayBuffer())
  assert.deepEqual(output, join(new Uint8Array([255, 216]), scan, new Uint8Array([255, 217])))
})
test('JPEG retains minimal orientation while discarding the original EXIF contents', async () => {
  const image = join(new Uint8Array([255, 216]), jpegSegment(0xe1, join(Buffer.from('Exif\0\0'), exif)), new Uint8Array([255, 217]))
  const output = Buffer.from(await removeImageMetadata(image, 'image/jpeg').arrayBuffer())
  assert.equal(output.includes('private'), false)
  assert.equal(output[6 + 6 + 18], 6)
  assert.equal(output.readUInt16BE(4), 34)
})
test('WebP cleaning updates RIFF length and extended flags without changing pixels', async () => {
  function webpChunk(type: string, data: Uint8Array) {
    const output = Buffer.alloc(8 + data.length + data.length % 2)
    output.write(type); output.writeUInt32LE(data.length, 4); output.set(data, 8)
    return output
  }
  const extended = new Uint8Array(10); extended[0] = 0x0c
  const pixels = webpChunk('VP8 ', new Uint8Array([1, 2, 3]))
  const body = join(webpChunk('VP8X', extended), webpChunk('EXIF', Buffer.from('private')), webpChunk('XMP ', Buffer.from('private')), pixels)
  const header = Buffer.from('RIFF0000WEBP'); header.writeUInt32LE(body.length + 4, 4)
  const output = Buffer.from(await removeImageMetadata(join(header, body), 'image/webp').arrayBuffer())
  assert.equal(output.includes('private'), false)
  assert.equal(output[20], 0)
  assert.equal(output.readUInt32LE(4), output.length - 8)
  assert.deepEqual(output.subarray(-pixels.length), Buffer.from(pixels))
})
test('truncated metadata chunks fail instead of returning a damaged image', () => {
  assert.throws(() => removeImageMetadata(png().subarray(0, 30), 'image/png'))
  assert.throws(() => removeImageMetadata(new Uint8Array([255, 216, 255, 225, 255, 255]), 'image/jpeg'))
})
