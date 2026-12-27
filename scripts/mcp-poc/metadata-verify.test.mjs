import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { crc32 } from 'node:zlib'
import { removeImageMetadata } from '../../app/processing/image-transform/metadata.ts'
import { metadataFixture, verifyMetadata, verifyMetadataPolicy } from './metadata-verify.mjs'

// This only exercises the offline verifier. Browser trials use the downloaded bytes.
async function cleaned(source) {
  return Buffer.from(await removeImageMetadata(source.data, source.mime).arrayBuffer())
}

function changed(bytes, offset) {
  assert.ok(offset >= 0 && offset < bytes.length)
  const copy = Buffer.from(bytes)
  copy[offset] ^= 1
  return copy
}

test('metadata verification requires original encoding and color, with only non-default EXIF orientation', async () => {
  for (const format of ['jpeg', 'png', 'webp']) {
    for (const orientation of [1, 6]) {
      const source = await metadataFixture(format, { orientation })
      const output = await cleaned(source)
      const report = await verifyMetadata(source, output)
      assert.ok(report.encodedBytes > 0 && report.removed.includes('GPS') && report.removed.includes('XMP'))
      assert.ok(report.retained.includes('ICC'))
      assert.equal(report.retained.includes('orientation'), orientation > 1)
      assert.equal(report.retained.includes('Adobe'), format === 'jpeg')
      assert.deepEqual([report.width, report.height], orientation === 1 ? [24, 18] : [18, 24])
      await assert.rejects(verifyMetadata(source, source.data))
      await assert.rejects(verifyMetadata(source, Buffer.concat([output, Buffer.of(0)])))
    }
  }
})

test('JPEG rejects hidden TIFF padding, changed orientation, ICC, Adobe transform and encoded scan corruption', async () => {
  const source = await metadataFixture('jpeg')
  const output = await cleaned(source)
  const tiff = output.indexOf('II*\0')
  assert.ok(tiff >= 0)
  for (const offset of [tiff + 20, tiff + 18, output.indexOf('acsp'), output.indexOf('Adobe') + 11, output.length - 6]) {
    await assert.rejects(verifyMetadata(source, changed(output, offset)))
  }
  await assert.rejects(verifyMetadata(source, await cleaned({ ...source, data: source.referenceData })))
  const trailingComment = bytes => Buffer.concat([bytes.subarray(0, -2), Buffer.from('fffe000341ffd9', 'hex')])
  await assert.rejects(verifyMetadata({ ...source, data: trailingComment(source.data) }, trailingComment(output)), /Unknown JPEG/)
})

test('PNG rejects a bad CRC and recomputed valid CRCs over changed ICC or IDAT payloads', async () => {
  const source = await metadataFixture('png')
  const output = await cleaned(source)
  for (const type of ['iCCP', 'IDAT']) {
    const offset = output.indexOf(type)
    const end = offset + 4 + output.readUInt32BE(offset - 4)
    const altered = changed(output, end - 1)
    await assert.rejects(verifyMetadata(source, altered), /Bad PNG CRC/)
    altered.writeUInt32BE(crc32(altered.subarray(offset, end)), end)
    await assert.rejects(verifyMetadata(source, altered), /changed/)
  }
})

test('WebP checks RIFF length, VP8X flags, ICC and compressed VP8 bytes', async () => {
  const source = await metadataFixture('webp')
  const output = await cleaned(source)
  for (const offset of [4, output.indexOf('VP8X') + 8, output.indexOf('acsp'), output.length - 3]) {
    await assert.rejects(verifyMetadata(source, changed(output, offset)))
  }
})

test('ordinary files require no declared orientation, fixture tags or profile', async () => {
  for (const format of ['jpeg', 'png', 'webp']) {
    const ext = format === 'jpeg' ? 'jpg' : format
    for (const kind of ['basic', 'metadata']) {
      const data = await readFile(new URL('../../app/processing/exif-viewer/fixtures/' + kind + '.' + ext, import.meta.url))
      const source = { mime: 'image/' + format, data }
      const result = await verifyMetadataPolicy(source, await cleaned(source))
      assert.deepEqual([result.width, result.height, result.orientation, result.retained], [24, 18, 1, []])
      if (kind === 'metadata') await assert.rejects(verifyMetadataPolicy(source, data))
    }
  }
  const gray = { mime: 'image/jpeg', data: await readFile(new URL('fixtures/slimdeer-gray.jpg', import.meta.url)) }
  const result = await verifyMetadataPolicy(gray, await cleaned(gray))
  assert.deepEqual([result.width, result.height], [192, 128])
})

test('orientation comes from the source TIFF, including reflections and swapped axes', async () => {
  for (let orientation = 1; orientation <= 8; orientation++) {
    const { mime, data } = await metadataFixture('jpeg', { orientation })
    const result = await verifyMetadataPolicy({ mime, data }, await cleaned({ mime, data }))
    assert.equal(result.orientation, orientation)
    assert.deepEqual([result.width, result.height], orientation >= 5 ? [18, 24] : [24, 18])
  }
})

test('the ordinary host never exposes private bytes or parser diagnostics on failure', async () => {
  const source = await metadataFixture('jpeg')
  const output = await cleaned(source)
  output.write('PRIVATE', output.indexOf('II*\0'))
  await assert.rejects(verifyMetadataPolicy(source, output), error =>
    error.message === 'Metadata policy verification failed' && !error.cause && !Object.keys(error).length)
})

test('JPEG checks markers after tables and rejects malformed segments, extra scans and trailing bytes even on both sides', async () => {
  const source = await metadataFixture('jpeg')
  const { data } = source
  const scan = data.indexOf(Buffer.of(0xff, 0xda))
  const inserted = Buffer.concat([data.subarray(0, scan), Buffer.from('fffe000341', 'hex'), data.subarray(scan)])
  await verifyMetadata({ ...source, data: inserted }, await cleaned(source))
  const output = await cleaned(source)
  const first = output.indexOf(Buffer.of(0xff, 0xdb))
  const damaged = Buffer.from(output)
  damaged.writeUInt16BE(1, first + 2)
  for (const invalid of [
    damaged, Buffer.concat([output, Buffer.of(1)]),
    Buffer.concat([output.subarray(0, -2), output.subarray(output.indexOf(Buffer.of(0xff, 0xda)))]),
    Buffer.concat([output.subarray(0, first), Buffer.from('fffe000341', 'hex'), output.subarray(first)]),
  ]) await assert.rejects(verifyMetadataPolicy({ ...source, data: invalid }, invalid))
})

function chunk(name, data) {
  const bytes = Buffer.alloc(data.length + 12)
  bytes.writeUInt32BE(data.length)
  bytes.write(name, 4)
  bytes.set(data, 8)
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
  return bytes
}

test('PNG supports repeated contiguous IDAT and reordered text, but no interleaved or post-image color data', async () => {
  const source = await metadataFixture('png')
  const { data } = source
  const at = data.indexOf('IDAT')
  const text = data.subarray(data.indexOf('tEXt') - 4, at - 4)
  const header = data.subarray(0, data.indexOf('tEXt') - 4)
  const first = chunk('IDAT', data.subarray(at + 4, at + 12))
  const rest = chunk('IDAT', data.subarray(at + 12, at + 4 + data.readUInt32BE(at - 4)))
  const end = data.subarray(-12)
  const valid = { ...source, data: Buffer.concat([header, first, rest, text, end]) }
  await verifyMetadata(valid, await cleaned(valid))
  const gamma = chunk('gAMA', Buffer.of(0, 0, 1, 2))
  for (const invalid of [Buffer.concat([header, first, text, rest, end]), Buffer.concat([header, first, rest, gamma, end])]) {
    await assert.rejects(verifyMetadataPolicy({ ...source, data: invalid }, await cleaned(valid)))
  }
})

test('WebP verifies flags independently of metadata order and rejects unsupported animation', async () => {
  const source = await metadataFixture('webp', { orientation: 8 })
  const { data } = source
  const exif = data.indexOf('EXIF')
  const xmp = data.indexOf('XMP ')
  const reordered = Buffer.concat([data.subarray(0, exif), data.subarray(xmp), data.subarray(exif, xmp)])
  const output = await cleaned(source)
  await verifyMetadata({ ...source, data: reordered }, output)
  for (const bit of [2, 4, 8, 16, 32, 128]) {
    const invalid = Buffer.from(reordered)
    invalid[20] ^= bit
    await assert.rejects(verifyMetadataPolicy({ ...source, data: invalid }, output))
  }
})
