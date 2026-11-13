import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { encode } from 'fast-png'
import { decodePDFRawStream, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import type { PDFArray } from 'pdf-lib'
import { calculatePrintLayout } from '../../utils/print-layout'
import type { PrintLayoutItem, PrintLayoutResult } from '../../utils/print-layout'
import { inspectBlackAndWhiteFile } from '../black-and-white/image'
import { generatePrintPdf } from './pdf'
import type { PrintPdfImage } from './pdf'

const pt = (mm: number) => mm * 72 / 25.4
const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`)
const png = encode({ width: 120, height: 80, channels: 4, data: new Uint8Array(120 * 80 * 4).fill(128) })
const source = (id = 'image', file = new File([new Uint8Array(png)], 'private.png', { type: 'image/png' })): PrintPdfImage => ({ id, file, widthPx: 120, heightPx: 80 })
const box = (imageId = 'image', rotation: PrintLayoutItem['rotation'] = 0): PrintLayoutItem => ({ imageId, xMm: 17, yMm: 31, widthMm: rotation % 180 ? 40 : 60, heightMm: rotation % 180 ? 60 : 40, rotation })
const layout = (items = [box()]): PrintLayoutResult => ({ pages: [{ widthMm: 210, heightMm: 297, items }] })
const load = async (blob: Blob) => PDFDocument.load(await blob.arrayBuffer())

test('PNG export is a valid application/pdf Blob with exact A4 units and Actual Size preference', async () => {
  const result = await generatePrintPdf({ layout: layout(), images: [source()] })
  assert.equal(result.type, 'application/pdf')
  const document = await load(result)
  assert.equal(document.getPageCount(), 1)
  near(document.getPage(0).getWidth(), pt(210))
  near(document.getPage(0).getHeight(), pt(297))
  assert.equal(document.catalog.getOrCreateViewerPreferences().getPrintScaling(), 'None')
})

test('ordinary JPEG stays an original DCT stream at full source resolution, without browser Canvas', async () => {
  const bytes = await readFile(new URL('../exif-viewer/fixtures/basic.jpg', import.meta.url))
  const file = new File([new Uint8Array(bytes)], 'original.jpg', { type: 'image/jpeg' })
  const { width, height } = await inspectBlackAndWhiteFile(file)
  const document = await load(await generatePrintPdf({ layout: layout(), images: [{ id: 'image', file, widthPx: width, heightPx: height }] }))
  const streams = document.context.enumerateIndirectObjects().map(([, value]) => value)
    .filter((value): value is PDFRawStream => value instanceof PDFRawStream && value.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))
  assert.equal(streams.length, 1)
  const stream = streams[0]!
  assert.equal(stream.dict.get(PDFName.of('Filter')), PDFName.of('DCTDecode'))
  assert.equal(stream.dict.get(PDFName.of('Width'))?.toString(), String(width))
  assert.equal(stream.dict.get(PDFName.of('Height'))?.toString(), String(height))
  assert.deepEqual(Buffer.from(stream.getContents()), bytes)
})

test('PDF preserves supplied page order, sizes and custom item coordinates without calculating a layout', async () => {
  const input = { pages: [
    { widthMm: 297, heightMm: 210, items: [{ ...box('second'), xMm: 72.3, yMm: 14.8 }] },
    { widthMm: 210, heightMm: 297, items: [{ ...box('first'), xMm: 25.4, yMm: 100 }] },
  ] }
  const before = structuredClone(input)
  const document = await load(await generatePrintPdf({ layout: input, images: [source('first'), source('second')] }))
  assert.deepEqual(input, before)
  assert.equal(document.getPageCount(), 2)
  near(document.getPage(0).getWidth(), pt(297))
  near(document.getPage(0).getHeight(), pt(210))
  near(document.getPage(1).getWidth(), pt(210))
  near(document.getPage(1).getHeight(), pt(297))
})

test('all clockwise rotations map PDF image corners onto exactly the engine bounding box', async () => {
  for (const rotation of [0, 90, 180, 270] as const) {
    const item = box('image', rotation)
    const document = await load(await generatePrintPdf({ layout: layout([item]), images: [source()] }))
    const page = document.getPage(0)
    const streams = page.node.Contents() as PDFArray
    const content = Array.from({ length: streams.size() }, (_, i) => {
      const stream = document.context.lookup(streams.get(i))
      assert.ok(stream instanceof PDFRawStream)
      return Buffer.from(decodePDFRawStream(stream).decode()).toString()
    }).join('\n')
    const matrices = [...content.matchAll(/([-\d.eE]+) ([-\d.eE]+) ([-\d.eE]+) ([-\d.eE]+) ([-\d.eE]+) ([-\d.eE]+) cm/g)].map(match => match.slice(1).map(Number))
    // pdf-lib writes translate, rotate, scale, skew in that order.
    const [translate, rotate, scale] = matrices
    assert.ok(translate && rotate && scale)
    const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => {
      const xx = x! * scale[0]!, yy = y! * scale[3]!
      return [translate[4]! + rotate[0]! * xx + rotate[2]! * yy, translate[5]! + rotate[1]! * xx + rotate[3]! * yy]
    })
    near(Math.min(...corners.map(point => point[0]!)), pt(item.xMm))
    near(Math.max(...corners.map(point => point[0]!)), pt(item.xMm + item.widthMm))
    near(Math.min(...corners.map(point => point[1]!)), pt(297 - item.yMm - item.heightMm))
    near(Math.max(...corners.map(point => point[1]!)), pt(297 - item.yMm))
  }
})

test('all grids and Auto export the supplied pages including partial final pages', async () => {
  for (const mode of [1, 2, 4, 6, 'auto'] as const) {
    const count = mode === 6 ? 13 : 5
    const images = Array.from({ length: count }, (_, index) => source(String(index)))
    const common = { images: images.map(image => ({ ...image, rotation: 0 as const })), paper: 'A4' as const, orientation: 'portrait' as const, marginMm: 10, gapMm: 5 }
    const result = calculatePrintLayout(mode === 'auto' ? { ...common, mode } : { ...common, mode: 'grid', grid: mode })
    const document = await load(await generatePrintPdf({ layout: result, images }))
    assert.equal(document.getPageCount(), result.pages.length)
    if (mode === 4) assert.equal(document.getPageCount(), 2)
    if (mode === 6) assert.equal(document.getPageCount(), 3)
  }
})

test('transparent PNG retains a soft mask rather than a black or flattened background', async () => {
  const document = await load(await generatePrintPdf({ layout: layout(), images: [source()] }))
  assert.ok(document.context.enumerateIndirectObjects().some(([, value]) => value instanceof PDFRawStream && value.dict.has(PDFName.of('SMask'))))
})

test('matching is by stable ID; repeated File instances embed only one pixel resource', async () => {
  const first = source('a'), second = source('b', first.file)
  const document = await load(await generatePrintPdf({ layout: layout([box('b'), { ...box('a'), yMm: 120 }]), images: [first, second] }))
  const resources = document.getPage(0).node.Resources()!
  const images = resources.lookup(PDFName.of('XObject'))
  assert.ok(images)
  const streams = document.context.enumerateIndirectObjects().filter(([, value]) => value instanceof PDFRawStream && value.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))
  assert.equal(streams.length, 2, 'One PNG image plus its alpha mask')
})

test('empty layouts, missing resources, invalid geometry and corrupt/oversized images fail explicitly', async () => {
  await assert.rejects(generatePrintPdf({ layout: { pages: [] }, images: [] }), /pdfEmpty/)
  await assert.rejects(generatePrintPdf({ layout: layout(), images: [] }), /pdfMissingImage/)
  await assert.rejects(generatePrintPdf({ layout: layout([{ ...box(), xMm: NaN }]), images: [source()] }), /pdfInvalidLayout/)
  await assert.rejects(generatePrintPdf({ layout: layout([{ ...box(), widthMm: 210 }]), images: [source()] }), /pdfInvalidLayout/)
  await assert.rejects(generatePrintPdf({ layout: layout(), images: [source(), source()] }), /pdfInvalidLayout/)
  await assert.rejects(generatePrintPdf({ layout: layout(), images: [source('image', new File(['broken'], 'bad.png', { type: 'image/png' }))] }), /pdfInvalidImage/)
  await assert.rejects(generatePrintPdf({ layout: layout(), images: [{ ...source(), widthPx: 100_000 }] }), /pdfTooLarge/)
  await assert.rejects(generatePrintPdf({ layout: layout(), images: [{ ...source(), widthPx: 1 }] }), /pdfInvalidImage/)
})

test('cancellation is cooperative and no partial PDF is returned', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(generatePrintPdf({ layout: layout(), images: [source()] }, { signal: controller.signal }), error => error instanceof Error && error.message === 'Processing cancelled')
})
