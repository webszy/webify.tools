import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { formatMetadataValue, normalizeMetadata } from './presentation'
import { extractWebpExif, readParsedMetadata } from './reader'

const facts = { name: 'photo.jpg', type: 'JPEG', size: 4096, width: 640, height: 480 }
const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url))

test('formatter handles readable values and preserves dates without invented timezone', () => {
  assert.equal(formatMetadataValue('2024:02:03 12:34:56.123'), '2024-02-03 12:34:56.123')
  assert.equal(formatMetadataValue('2024-02-03T12:34:56+08:00'), '2024-02-03T12:34:56+08:00')
  assert.equal(formatMetadataValue(new Date('2024-02-03T12:34:56Z')), '2024-02-03T12:34:56.000Z')
  assert.equal(formatMetadataValue(true), 'Yes')
  assert.equal(formatMetadataValue(false), 'No')
  assert.equal(formatMetadataValue(0), '0')
  assert.equal(formatMetadataValue(0.00000001), '1e-8')
  assert.equal(formatMetadataValue(['red', 'blue']), 'red, blue')
  assert.equal(formatMetadataValue({ author: 'Ada', edition: 2 }), 'author: Ada; edition: 2')
  assert.equal(formatMetadataValue('<img src=x onerror=alert(1)>'), '<img src=x onerror=alert(1)>')
})

test('formatter excludes binary, invalid, large collections, and cycles', () => {
  for (const value of [undefined, null, NaN, Infinity, () => {}, new Date('invalid'), new ArrayBuffer(10), new Uint8Array(10), new DataView(new ArrayBuffer(2)), new Blob(['binary']), Array(1000).fill(1)]) {
    assert.equal(formatMetadataValue(value), null)
  }
  const cycle: Record<string, unknown> = { title: 'Readable' }
  cycle.self = cycle
  assert.equal(formatMetadataValue(cycle), 'title: Readable')
  assert.equal(formatMetadataValue({ thumbnail: 'binary text', caption: 'Readable' }), 'caption: Readable')
  assert.equal(formatMetadataValue('x'.repeat(50000))?.length, 4001)
})

test('normalization maps camera, capture, GPS and binary filtering without changing raw tags', () => {
  const raw = {
    Make: 'Camera', Model: 'Model', FNumber: 2.8, ExposureTime: 1 / 125, ISO: 200,
    DateTimeOriginal: '2024:02:03 12:34:56', OffsetTimeOriginal: '+08:00',
    GPSLatitude: [34, 20, 29.76], GPSLatitudeRef: 'N', GPSLongitude: [108, 56, 23.28], GPSLongitudeRef: 'W',
    GPSAltitude: 10, GPSAltitudeRef: new Uint8Array([1]),
    thumbnail: new Uint8Array([1, 2]), errors: [new Error('internal')], _private: 'internal',
    Copyright: 'Long text', callback: () => {},
  }
  const original = structuredClone({ ...raw, callback: undefined })
  const view = normalizeMetadata(raw, facts)
  const value = (section: string, label: string) => view.sections.find(item => item.id === section)?.fields.find(item => item.label === label)?.value
  assert.equal(value('camera', 'Camera make'), 'Camera')
  assert.equal(value('capture', 'Exposure time'), '1/125 s')
  assert.equal(value('capture', 'Aperture'), 'f/2.8')
  assert.equal(value('capture', 'Date taken'), '2024-02-03 12:34:56 +08:00')
  assert.equal(value('location', 'Latitude'), '34.3416')
  assert.equal(value('location', 'Longitude'), '-108.9398')
  assert.equal(value('location', 'Altitude'), '-10 m')
  assert.equal(view.hasLocation, true)
  const south = normalizeMetadata({ GPSLatitude: 34.3416, GPSLatitudeRef: 'S', GPSLongitude: 108.9398, GPSLongitudeRef: 'W' }, facts)
  assert.equal(south.sections.find(section => section.id === 'location')?.fields[0]?.value, '-34.3416')
  assert.equal(view.hasMetadata, true)
  assert.ok(!view.allFields.some(field => /thumbnail|errors|_private|callback|GPSAltitudeRef/.test(field.key)))
  assert.deepEqual({ ...raw, callback: undefined }, original)
})

test('empty metadata keeps file facts and decoded dimensions, without empty groups', () => {
  const view = normalizeMetadata({}, facts)
  assert.deepEqual(view.sections.map(section => section.id), ['file', 'image'])
  assert.equal(view.sections[0]?.fields.find(field => field.label === 'Dimensions')?.value, '640 × 480')
  assert.equal(view.hasMetadata, false)
  assert.equal(view.hasLocation, false)
  assert.deepEqual(view.allFields, [])
  assert.equal(normalizeMetadata({ ImageWidth: 24, ImageHeight: 18, BitDepth: 8, Compression: 'Deflate' }, facts).hasMetadata, false)
})

test('APEX aperture and partial GPS retain their real meaning', () => {
  const view = normalizeMetadata({ ApertureValue: 4, GPSAltitude: 20 }, facts)
  assert.equal(view.sections.find(section => section.id === 'capture')?.fields[0]?.value, 'f/4')
  assert.equal(view.hasLocation, true)
  const naive = normalizeMetadata({ DateTimeOriginal: '2024:02:03 12:34:56' }, facts)
  assert.equal(naive.sections.find(section => section.id === 'capture')?.fields[0]?.value, '2024-02-03 12:34:56')
})

for (const [extension, mimeType] of [['jpg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']] as const) {
  test(`${extension} reads EXIF and GPS from a small valid image`, async () => {
    const raw = await readParsedMetadata(await fixture(`metadata.${extension}`), mimeType)
    assert.equal(raw.Make, 'Webify test camera')
    assert.equal(raw.Model, 'Inspector fixture')
    assert.equal(raw.DateTimeOriginal, '2024:02:03 12:34:56')
    assert.equal(raw.latitude, 34.3416)
    assert.equal(raw.longitude, 108.9398)
    const view = normalizeMetadata(raw, facts)
    assert.equal(view.hasMetadata, true)
    assert.equal(view.hasLocation, true)
  })
  test(`${extension} without EXIF is a normal empty metadata result`, async () => {
    const raw = await readParsedMetadata(await fixture(`basic.${extension}`), mimeType)
    assert.equal(normalizeMetadata(raw, facts).hasMetadata, false)
  })
}

test('WebP extractor rejects corrupt lengths, and accepts bare TIFF as well as Exif prefix', async () => {
  const bytes = new Uint8Array(await fixture('metadata.webp'))
  const extracted = await extractWebpExif(new Blob([bytes]))
  assert.ok(extracted)
  assert.ok(['II', 'MM'].includes(String.fromCharCode(...extracted.subarray(0, 2))))
  const container = new Uint8Array(20 + extracted.length + extracted.length % 2)
  container.set(new TextEncoder().encode('RIFF'), 0)
  new DataView(container.buffer).setUint32(4, container.length - 8, true)
  container.set(new TextEncoder().encode('WEBPEXIF'), 8)
  new DataView(container.buffer).setUint32(16, extracted.length, true)
  container.set(extracted, 20)
  assert.equal((await readParsedMetadata(container, 'image/webp')).Make, 'Webify test camera')
  const corrupt = bytes.slice()
  new DataView(corrupt.buffer).setUint32(4, 0xffffffff, true)
  await assert.rejects(extractWebpExif(new Blob([corrupt])), /length/)
})

test('corrupt EXIF and cancellation reject without leaking parser errors to UI', async () => {
  await assert.rejects(readParsedMetadata(new Uint8Array([255, 216, 255, 225, 0, 8, 69, 120, 105, 102, 0, 0, 1]), 'image/jpeg'))
  const controller = new AbortController()
  const pending = readParsedMetadata(await fixture('metadata.jpg'), 'image/jpeg', controller.signal)
  controller.abort()
  await assert.rejects(pending, error => error instanceof Error && error.name === 'ProcessingError')
})
