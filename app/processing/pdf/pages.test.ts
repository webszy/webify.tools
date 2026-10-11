import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNull, PDFNumber, PDFRawStream, PDFRef, PDFString } from 'pdf-lib'
import { ProcessingError } from '../errors'
import { mergePdfBytes } from '../merge-pdf/merge'
import { splitPdfBytes } from '../split-pdf/split'
import { copyPdfPages } from './pages'

async function sharedImagePdf(pageCount: number) {
  const document = await PDFDocument.create()
  const image = document.context.register(document.context.flateStream(randomBytes(128 * 128 * 3), {
    Type: 'XObject', Subtype: 'Image', Width: 128, Height: 128, ColorSpace: 'DeviceRGB', BitsPerComponent: 8,
  }))
  for (let index = 0; index < pageCount; index++) {
    const page = document.addPage([240, 320])
    page.node.set(PDFName.Resources, document.context.obj({ XObject: { Shared: image } }))
    page.node.set(PDFName.Contents, document.context.register(document.context.flateStream(new TextEncoder().encode('q 128 0 0 128 20 40 cm /Shared Do Q'))))
  }
  return document.save()
}

function imageCount(document: PDFDocument) {
  return document.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFRawStream && object.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')).length
}

test('merge and multi-page split keep a shared image only once per output', async () => {
  const source = await sharedImagePdf(20)
  const extra = await PDFDocument.create()
  extra.addPage([100, 100])
  const merged = await mergePdfBytes([source, await extra.save()])
  const [split] = await splitPdfBytes(source, [Array.from({ length: 20 }, (_, index) => index + 1)])
  assert.ok(split)
  for (const bytes of [merged.bytes, split.bytes]) {
    assert.equal(imageCount(await PDFDocument.load(bytes)), 1)
    assert.ok(bytes.byteLength < source.byteLength * 2, 'shared resources must not grow with the number of pages')
  }
  assert.equal(merged.pageCount, 21)
  assert.equal((await PDFDocument.load(split.bytes)).getPageCount(), 20)
})

type LinkKind = 'direct' | 'action' | 'named' | 'legacy'

async function linkedPdf(kind: LinkKind) {
  const document = await PDFDocument.create()
  const first = document.addPage([240, 320])
  const second = document.addPage([300, 400])
  // The distinct stream also lets the exclusion test detect hidden copied content.
  second.node.set(PDFName.Contents, document.context.register(document.context.stream(new TextEncoder().encode('% EXCLUDED_PAGE_CONTENT\n'))))
  const destination = document.context.obj([second.ref, 'XYZ', null, 190, 1.25])
  let link: Record<string, unknown>
  if (kind === 'direct') link = { Dest: destination }
  else if (kind === 'action') link = { A: { S: 'GoTo', D: destination } }
  else if (kind === 'named') {
    const leaf = document.context.register(document.context.obj({ Names: [PDFString.of('chapter'), { D: destination }] }))
    document.catalog.set(PDFName.of('Names'), document.context.obj({ Dests: { Kids: [leaf] } }))
    link = { A: { S: 'GoTo', D: PDFString.of('chapter') } }
  }
  else {
    document.catalog.set(PDFName.of('Dests'), document.context.obj({ chapter: { D: destination } }))
    link = { Dest: PDFName.of('chapter') }
  }
  const internal = document.context.register(document.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [20, 240, 160, 270], P: first.ref, ...link }))
  const external = document.context.register(document.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [20, 200, 160, 230], P: first.ref, A: { S: 'URI', URI: PDFString.of('https://example.com') } }))
  first.node.set(PDFName.Annots, document.context.obj([internal, external]))
  return document
}

function assertLinks(document: PDFDocument, ownerIndex: number, targetIndex: number | null) {
  const page = document.getPage(ownerIndex)
  const annotations = page.node.Annots()
  assert.ok(annotations)
  const internal = annotations.lookup(0, PDFDict)
  const action = internal.lookup(PDFName.of('A'))
  const destination = internal.lookup(PDFName.of('Dest')) ?? (action instanceof PDFDict ? action.lookup(PDFName.of('D')) : undefined)
  if (targetIndex == null) {
    assert.equal(destination, undefined)
    assert.equal(action, undefined)
  }
  else {
    assert.ok(destination instanceof PDFArray)
    assert.equal(destination.get(0).toString(), document.getPage(targetIndex).ref.toString())
    assert.equal(destination.get(1), PDFName.of('XYZ'))
    assert.equal(destination.get(2), PDFNull)
    assert.equal(destination.lookup(3, PDFNumber).asNumber(), 190)
    assert.equal(destination.lookup(4, PDFNumber).asNumber(), 1.25)
  }
  const external = annotations.lookup(1, PDFDict).lookup(PDFName.of('A'), PDFDict)
  assert.equal(external.lookup(PDFName.of('S')), PDFName.of('URI'))
  assert.equal(external.lookup(PDFName.of('URI'), PDFString).decodeText(), 'https://example.com')
  for (let index = 0; index < annotations.size(); index++) {
    assert.ok(annotations.get(index) instanceof PDFRef)
    assert.equal(annotations.lookup(index, PDFDict).get(PDFName.of('P'))?.toString(), page.ref.toString())
  }
}

for (const kind of ['direct', 'action', 'named', 'legacy'] as const) {
  test(`merge remaps ${kind} links within each source, including duplicate documents`, async () => {
    const source = await (await linkedPdf(kind)).save()
    const merged = await mergePdfBytes([source, source])
    const document = await PDFDocument.load(merged.bytes)
    assertLinks(document, 0, 1)
    assertLinks(document, 2, 3)
  })

  test(`split remaps ${kind} links after reordering and removes excluded targets`, async () => {
    const source = await (await linkedPdf(kind)).save()
    const [reordered] = await splitPdfBytes(source, [[2, 1]])
    assert.ok(reordered)
    assertLinks(await PDFDocument.load(reordered.bytes), 1, 0)
    const [excluded] = await splitPdfBytes(source, [[1], [2]])
    assert.ok(excluded)
    const document = await PDFDocument.load(excluded.bytes)
    assertLinks(document, 0, null)
    assert.equal(document.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFDict && object.lookup(PDFName.Type) === PDFName.Page).length, 1)
    assert.equal(new TextDecoder().decode(excluded.bytes).includes('EXCLUDED_PAGE_CONTENT'), false)
  })
}

test('cancelled copying restores source annotations for subsequent attempts', async (t) => {
  const source = await linkedPdf('action')
  const original = source.getPage(0).node.get(PDFName.Annots)
  const output = await PDFDocument.create()
  const copy = output.copyPages.bind(output)
  const controller = new AbortController()
  t.mock.method(output, 'copyPages', async (...args: Parameters<typeof copy>) => {
    const pages = await copy(...args)
    controller.abort()
    return pages
  })
  await assert.rejects(copyPdfPages(source, output, [0, 1], { signal: controller.signal }), error => error instanceof ProcessingError && error.code === 'cancelled')
  assert.equal(source.getPage(0).node.get(PDFName.Annots), original)
  const retried = await PDFDocument.create()
  for (const page of await copyPdfPages(source, retried, [0, 1])) retried.addPage(page)
  assertLinks(await PDFDocument.load(await retried.save()), 0, 1)
  assert.equal(source.getPage(0).node.get(PDFName.Annots), original)
})
