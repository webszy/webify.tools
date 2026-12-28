import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import exifr from 'exifr'
import { structure } from './alpha-icon.mjs'
import { inspectPng } from '../../app/processing/png/inspect.ts'
import { removeMetadataDefinition } from '../../app/agent/tools/remove-metadata.ts'
import { labLimits } from './local-session.mjs'

// Closed SDK fixtures: the EXIF Viewer landscape, its synthetic TIFF (including
// GPS), and Smart Print's synthetic linear RGB profile. No system/user files.
const resource = path => readFile(new URL('../../app/processing/' + path, import.meta.url))
const dimensions = { width: 24, height: 18 }
const exifHeader = Buffer.from('Exif\0\0')
const iccHeader = Buffer.from('ICC_PROFILE\0\x01\x01')
const adobe = Buffer.from('41646f626500640000000001', 'hex')
const xmp = Buffer.from('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" dc:source="MCP_SYNTH_XMP"/></rdf:RDF></x:xmpmeta>')
const comment = Buffer.from('MCP_SYNTH_Comment')
const iccp = Buffer.from('Linear RGB\0\0')

function jpegSegment(marker, ...parts) {
  const data = Buffer.concat(parts)
  const head = Buffer.from([0xff, marker, 0, 0])
  head.writeUInt16BE(data.length + 2, 2)
  return Buffer.concat([head, data])
}

function pngChunk(type, ...parts) {
  const data = Buffer.concat([Buffer.from(type), ...parts])
  const chunk = Buffer.alloc(data.length + 8)
  chunk.writeUInt32BE(data.length - 4)
  chunk.set(data, 4)
  chunk.writeUInt32BE(crc32(data), chunk.length - 4)
  return chunk
}

function webpChunk(type, data) {
  const chunk = Buffer.alloc(8 + data.length + data.length % 2)
  chunk.write(type)
  chunk.writeUInt32LE(data.length, 4)
  chunk.set(data, 8)
  return chunk
}

function enrich(format, basic, tiff, profile) {
  if (format === 'jpeg') {
    assert.equal(basic.readUInt16BE(2), 0xffe0)
    const end = 4 + basic.readUInt16BE(4)
    return Buffer.concat([
      basic.subarray(0, end), jpegSegment(0xe1, exifHeader, tiff),
      jpegSegment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0'), xmp),
      jpegSegment(0xe2, iccHeader, profile), jpegSegment(0xee, adobe), jpegSegment(0xfe, comment), basic.subarray(end),
    ])
  }
  if (format === 'png') {
    structure(basic, 2, dimensions)
    return Buffer.concat([
      basic.subarray(0, 33), pngChunk('iCCP', iccp, deflateSync(profile)), pngChunk('eXIf', tiff),
      pngChunk('tEXt', Buffer.from('Comment\0'), comment),
      pngChunk('zTXt', Buffer.from('Author\0\0'), deflateSync(comment)),
      pngChunk('iTXt', Buffer.from('XML:com.adobe.xmp\0\0\0\0\0'), xmp), basic.subarray(33),
    ])
  }
  const extended = Buffer.alloc(10)
  extended[0] = 0x2c // ICC + EXIF + XMP
  extended.writeUIntLE(dimensions.width - 1, 4, 3)
  extended.writeUIntLE(dimensions.height - 1, 7, 3)
  const bytes = Buffer.concat([
    basic.subarray(0, 12), webpChunk('VP8X', extended), webpChunk('ICCP', profile),
    basic.subarray(12), webpChunk('EXIF', tiff), webpChunk('XMP ', xmp),
  ])
  bytes.writeUInt32LE(bytes.length - 8, 4)
  return bytes
}

export async function metadataFixture(format, { orientation = format === 'jpeg' ? 6 : 1 } = {}) {
  assert.ok(['jpeg', 'png', 'webp'].includes(format))
  assert.ok(Number.isInteger(orientation) && orientation >= 1 && orientation <= 8)
  const ext = format === 'jpeg' ? 'jpg' : format
  const [basic, tagged, profile] = await Promise.all([
    resource('exif-viewer/fixtures/basic.' + ext), resource('exif-viewer/fixtures/metadata.png'),
    resource('smart-print/fixtures/linear-rgb.icc'),
  ])
  assert.equal(tagged.toString('ascii', 37, 41), 'eXIf')
  const tiff = tagged.subarray(41, 41 + tagged.readUInt32BE(33))
  const entry = tiff.indexOf(Buffer.from('011200030000000100010000', 'hex'))
  assert.ok(entry >= 0)
  const referenceData = orientation === 1 ? undefined : enrich(format, basic, tiff, profile)
  tiff.writeUInt16BE(orientation, entry + 8)
  const { width, height } = dimensions
  return {
    name: 'MCP_SYNTH_metadata_' + orientation + '.' + ext, mime: 'image/' + format, orientation,
    width: orientation >= 5 ? height : width, height: orientation >= 5 ? width : height,
    encodedWidth: width, encodedHeight: height, data: enrich(format, basic, tiff, profile), referenceData,
  }
}

function setExif(parts, data) {
  assert.ok(!parts.tiff, 'Ambiguous EXIF')
  parts.prefixed = data.subarray(0, 6).equals(exifHeader)
  parts.tiff = parts.prefixed ? data.subarray(6) : data
}

// Only a single baseline scan is supported. Check the entire entropy stream
// for stuffed FF, ordered restarts and the final EOI, including on the source.
function jpegEnd(bytes, start, restart) {
  let next = 0
  for (let i = start; i < bytes.length; i++) {
    if (bytes[i] !== 0xff) continue
    const marker = bytes[++i]
    if (marker === 0) continue
    if (restart && marker === 0xd0 + next) {
      next = (next + 1) % 8
      continue
    }
    assert.ok(i > start + 1 && marker === 0xd9 && i === bytes.length - 1, 'Unknown JPEG scan structure')
    return
  }
  assert.fail('Missing JPEG EOI')
}

function jpegParts(bytes, input) {
  assert.equal(bytes.readUInt16BE(0), 0xffd8)
  const parts = { tags: new Set() }
  const coding = []
  const icc = []
  let count = 0, components, restart, totalProfiles
  let quantization = false, huffman = false
  for (let offset = 2; offset < bytes.length;) {
    assert.ok(++count <= 1024 && bytes[offset] === 0xff)
    const marker = bytes[offset + 1]
    const length = bytes.readUInt16BE(offset + 2)
    const end = offset + length + 2
    assert.ok(length >= 2 && end <= bytes.length)
    const data = bytes.subarray(offset + 4, end)
    if (marker === 0xda) {
      assert.ok(quantization && huffman && components && data[0] === components && data.length === 4 + 2 * components)
      assert.ok(data.subarray(-3).equals(Buffer.of(0, 63, 0)))
      jpegEnd(bytes, end, restart)
      assert.equal(icc.length, totalProfiles ?? 0)
      if (icc.length) parts.color = Buffer.concat(icc)
      parts.encoded = Buffer.concat([...coding, bytes.subarray(offset)])
      return parts
    }
    if (marker === 0xe1 && data.subarray(0, 6).equals(exifHeader)) setExif(parts, data)
    else if (marker === 0xe2 && data.toString('latin1', 0, 12) === 'ICC_PROFILE\0') {
      totalProfiles ??= data[13]
      assert.ok(data.length > 14 && data[12] === icc.length + 1 && data[13] === totalProfiles)
      icc.push(data.subarray(14))
    } else if (marker === 0xee && data.toString('latin1', 0, 5) === 'Adobe') {
      assert.ok(!parts.adobe && data.length === 12 && data[11] <= 2)
      parts.adobe = data
    } else if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      assert.ok(input, 'Unexpected JPEG metadata')
      if (marker === 0xe0) parts.tags.add('APP0')
      if (marker === 0xe1 && data.includes(xmp)) parts.tags.add('XMP')
      if (marker === 0xfe && data.equals(comment)) parts.tags.add('COM')
    } else {
      if (marker === 0xc0) {
        assert.ok(!components && data[0] === 8 && [1, 3].includes(data[5]) && data.length === 6 + data[5] * 3)
        components = data[5]
        parts.height = data.readUInt16BE(1)
        parts.width = data.readUInt16BE(3)
      } else if (marker === 0xdd) {
        assert.ok(restart === undefined && data.length === 2)
        restart = data.readUInt16BE()
      } else if (marker === 0xdb || marker === 0xc4) {
        const quant = marker === 0xdb
        if (quant) quantization = true
        else huffman = true
        assert.ok(data.length)
        for (let i = 0; i < data.length;) {
          assert.ok((data[i] & 15) <= 3 && (data[i] >> 4) <= (quant ? 0 : 1))
          i += quant ? 65 : 17 + data.subarray(i + 1, i + 17).reduce((a, b) => a + b, 0)
          assert.ok(i <= data.length)
        }
      } else assert.fail('Unsupported JPEG marker')
      coding.push(bytes.subarray(offset, end))
    }
    offset = end
  }
  assert.fail('Missing JPEG scan')
}

function pngParts(bytes, input) {
  // The existing PNG inspector checks signature, CRC, IHDR, contiguous IDAT,
  // palette geometry, terminal IEND and trailing bytes, independently of removal.
  let info
  try { info = inspectPng(bytes) }
  catch (error) {
    if (error.code === 'bad-crc') throw new Error('Bad PNG CRC', { cause: error })
    throw error
  }
  assert.ok(!info.isAnimated)
  const parts = { width: info.width, height: info.height, tags: new Set() }
  const coding = []
  const seen = new Set()
  let count = 0
  for (let offset = 8; offset < bytes.length;) {
    assert.ok(++count <= 1024)
    const type = bytes.toString('latin1', offset + 4, offset + 8)
    const end = offset + 8 + bytes.readUInt32BE(offset)
    const data = bytes.subarray(offset + 8, end)
    if (type === 'eXIf') setExif(parts, data)
    else if (removeMetadataDefinition.output.png.keepChunks.includes(type)) {
      assert.ok(!seen.has(type) || type === 'IDAT')
      if (!['IDAT', 'IEND'].includes(type)) assert.ok(!seen.has('IDAT'))
      if (['cHRM', 'gAMA', 'sRGB', 'iCCP', 'sBIT'].includes(type)) assert.ok(!seen.has('PLTE'))
      if (type === 'PLTE') assert.ok(!seen.has('tRNS') && !seen.has('bKGD') && ![0, 4].includes(info.colorType))
      if (type === 'tRNS') assert.ok(!info.hasAlphaChannel)
      if (type === 'iCCP') parts.color = data
      else coding.push(bytes.subarray(offset, end + 4))
      seen.add(type)
    } else {
      assert.ok(input && ['tEXt', 'iTXt', 'zTXt', 'pHYs', 'tIME'].includes(type), 'Unexpected PNG metadata')
      if (type === 'iTXt' && data.includes(xmp)) parts.tags.add('XMP')
      if (type === 'tEXt' && data.includes(comment)) parts.tags.add('tEXt')
      if (type === 'iTXt' || type === 'zTXt') parts.tags.add(type)
    }
    offset = end + 4
  }
  assert.ok(!parts.color || (parts.color.length > 3 && !seen.has('sRGB')))
  parts.encoded = Buffer.concat(coding)
  return parts
}

function webpParts(bytes, input) {
  assert.ok(bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP')
  assert.equal(bytes.readUInt32LE(4), bytes.length - 8)
  const chunks = new Map()
  for (let offset = 12; offset < bytes.length;) {
    const type = bytes.toString('latin1', offset, offset + 4)
    const length = bytes.readUInt32LE(offset + 4)
    const end = offset + 8 + length
    assert.ok(end <= bytes.length && length && !chunks.has(type))
    assert.ok(removeMetadataDefinition.output.webp.keepChunks.includes(type) || type === 'EXIF' || (input && type === 'XMP '))
    if (length % 2) assert.equal(bytes[end], 0)
    chunks.set(type, bytes.subarray(offset + 8, end))
    offset = end + length % 2
  }
  const order = [...chunks.keys()].filter(key => key !== 'EXIF' && key !== 'XMP ')
  const extended = chunks.get('VP8X')
  const parts = { tags: new Set(), color: chunks.get('ICCP'), extended: !!extended }
  const lossy = chunks.get('VP8 ')
  const alpha = chunks.get('ALPH')
  const image = lossy ?? chunks.get('VP8L')
  assert.ok(image && (!alpha || lossy))
  assert.deepEqual(order, [...(extended ? ['VP8X'] : []), ...(parts.color ? ['ICCP'] : []),
    ...(alpha ? ['ALPH'] : []), lossy ? 'VP8 ' : 'VP8L'])
  if (lossy) {
    assert.ok((image[0] & 17) === 16 && image.subarray(3, 6).toString('hex') === '9d012a')
    assert.ok((image.readUIntLE(0, 3) >>> 5) <= image.length - 10)
    parts.width = image.readUInt16LE(6)
    parts.height = image.readUInt16LE(8)
    assert.ok(parts.width <= 16383 && parts.height <= 16383 && image.length > 10)
  } else {
    assert.ok(image[0] === 0x2f && image.length > 5 && !(image[4] & 0xe0))
    const size = image.readUInt32LE(1)
    parts.width = (size & 0x3fff) + 1
    parts.height = ((size >>> 14) & 0x3fff) + 1
  }
  if (extended) {
    assert.ok(chunks.keys().next().value === 'VP8X' && extended.length === 10)
    const transparency = alpha || (!lossy && (image[4] & 0x10))
    const flags = (parts.color ? 32 : 0) | (transparency ? 16 : 0) | (chunks.has('EXIF') ? 8 : 0) | (chunks.has('XMP ') ? 4 : 0)
    assert.equal(extended.readUInt32LE(), flags)
    assert.deepEqual([extended.readUIntLE(4, 3) + 1, extended.readUIntLE(7, 3) + 1], [parts.width, parts.height])
  } else assert.equal(chunks.size, 1)
  if (chunks.has('EXIF')) setExif(parts, chunks.get('EXIF'))
  if (chunks.get('XMP ')?.equals(xmp)) parts.tags.add('XMP')
  parts.encoded = Buffer.concat(order.filter(type => !['VP8X', 'ICCP'].includes(type)).map(type => webpChunk(type, chunks.get(type))))
  return parts
}

const parsers = new Map([['image/jpeg', jpegParts], ['image/png', pngParts], ['image/webp', webpParts]])

async function readOrientation(tiff) {
  if (!tiff) return 1
  const order = tiff.toString('latin1', 0, 4)
  assert.ok(order === 'II*\0' || order === 'MM\0*')
  const read = (offset, count) => order[0] === 'I' ? tiff.readUIntLE(offset, count) : tiff.readUIntBE(offset, count)
  const first = read(4, 4)
  const entries = read(first, 2)
  assert.ok(first >= 8 && entries <= 1024 && first + 6 + 12 * entries <= tiff.length)
  let present = false
  for (let i = 0; i < entries; i++) {
    const pos = first + 2 + 12 * i
    if (read(pos, 2) !== 0x112) continue
    assert.ok(!present && read(pos + 2, 2) === 3 && read(pos + 4, 4) === 1)
    present = true
  }
  if (!present) return 1
  const { Orientation } = await exifr.parse(tiff, { pick: ['Orientation'], translateValues: false })
  assert.ok(Number.isInteger(Orientation) && Orientation >= 1 && Orientation <= 8)
  return Orientation
}

async function checkPolicy({ data, mime }, output) {
  const parse = parsers.get(mime)
  assert.ok(parse && Buffer.isBuffer(data) && Buffer.isBuffer(output))
  assert.ok(data.length <= labLimits.bytes && output.length <= labLimits.outputBytes)
  const before = parse(data, true)
  const after = parse(output, false)
  assert.ok(before.width && before.height && before.width * before.height <= labLimits.pixels, 'resource_limit')
  assert.ok(after.encoded.equals(before.encoded) && before.extended === after.extended, 'Encoded image changed')
  assert.ok(before.adobe ? before.adobe.equals(after.adobe) : !after.adobe, 'Adobe APP14 changed')
  assert.ok(before.color ? before.color.equals(after.color) : !after.color, 'ICC profile changed')
  const orientation = await readOrientation(before.tiff)
  // Unknown tags, another IFD, unreferenced bytes and non-zero padding are
  // forbidden even if a tag reader reports no GPS.
  if (orientation === 1) assert.equal(after.tiff, undefined)
  else {
    assert.ok(after.prefixed === before.prefixed && after.tiff.length === 26)
    assert.equal(after.tiff.subarray(0, 18).toString('hex'), '49492a000800000001001201030001000000')
    assert.equal(after.tiff.readUInt16LE(18), orientation)
    assert.ok(after.tiff.subarray(20).every(byte => byte === 0))
    const tags = await exifr.parse(after.tiff, { translateValues: false })
    assert.deepEqual(Object.keys(tags), ['Orientation'])
    assert.equal(tags.Orientation, orientation)
  }
  const { width, height } = before
  return {
    before,
    report: {
      mime, orientation, width: orientation >= 5 ? height : width, height: orientation >= 5 ? width : height,
      encodedBytes: after.encoded.length,
      retained: [...(before.color ? ['ICC'] : []), ...(before.adobe ? ['Adobe'] : []), ...(orientation > 1 ? ['orientation'] : [])],
    },
  }
}

// Structural gate for ordinary inputs. The host still needs the separate
// offline image decode and source pixel comparison required by the recipe.
export async function verifyMetadataPolicy(source, output) {
  try { return (await checkPolicy(source, output)).report }
  catch {
    // Decoder errors and assertion diffs may contain private metadata bytes.
    throw new Error('Metadata policy verification failed')
  }
}

// Additional positive evidence only for the deliberately enriched SDK samples.
export async function verifyMetadata(source, output) {
  const { before, report } = await checkPolicy(source, output)
  const { orientation, mime } = report
  assert.deepEqual([report.width, report.height, orientation], [source.width, source.height, source.orientation])
  const labels = mime === 'image/jpeg' ? ['APP0', 'COM'] : mime === 'image/png' ? ['tEXt', 'zTXt', 'iTXt'] : []
  for (const label of ['XMP', ...labels]) assert.ok(before.tags.has(label))
  if (mime === 'image/jpeg') assert.ok(before.adobe.equals(adobe))
  const profile = mime === 'image/png'
    ? inflateSync(before.color.subarray(iccp.length), { maxOutputLength: 4096 }) : before.color
  if (mime === 'image/png') assert.ok(before.color.subarray(0, iccp.length).equals(iccp))
  assert.ok(profile.equals(await resource('smart-print/fixtures/linear-rgb.icc')))
  const original = await exifr.parse(before.tiff, { translateValues: false })
  assert.ok(original.Orientation === orientation && original.Model && original.Artist && original.DateTimeOriginal)
  assert.ok(Number.isFinite(original.latitude) && Number.isFinite(original.longitude))
  return { ...report, removed: ['GPS', 'camera', 'author', 'timestamp', 'XMP', ...labels] }
}
