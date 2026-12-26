import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString } from 'pdf-lib'
import { unzipSync, zipSync } from 'fflate'
import { JSDOM } from 'jsdom'
import mammoth from 'mammoth'
import * as XLSX from 'xlsx'
import { documentFormat, inspectDocument, readDocumentFile, removeDocumentMetadata, verifyDocument } from './engine'
import { cleanOffice, inspectOffice } from './ooxml'
import { cleanPdf } from './pdf'
import { METADATA_LIMITS, MetadataError, publicMetadataError } from './types'
import { parseMetadataXml } from './xml'
import { changeFixture, fixtureDocx, fixturePdf, fixturePng, fixturePptx, fixtureRdf, fixtureSecret, fixtureText, fixtureXlsx, fixtureXmp, zipFixture } from './fixtures'

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
const encoded = (value: string) => new TextEncoder().encode(value)
const hasCode = (code: string) => (cause: unknown) => cause instanceof MetadataError && cause.code === code
const factories = { pdf: fixturePdf, docx: fixtureDocx, xlsx: fixtureXlsx, pptx: fixturePptx }

function xml(bytes: Uint8Array): Document {
  // JSDOM uses a separate XML parser from the engine's xmldom adapter.
  const dom = new JSDOM('')
  const document = new dom.window.DOMParser().parseFromString(text(bytes), 'application/xml')
  assert.equal(document.getElementsByTagName('parsererror').length, 0)
  dom.window.close()
  return document
}

function assertOfficeContent(before: Uint8Array, after: Uint8Array) {
  const expected = unzipSync(before)
  const actual = unzipSync(after)
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort())
  for (const [path, bytes] of Object.entries(expected)) {
    if (!/^docProps\/(?:core|app|custom)\.xml$/.test(path)) assert.deepEqual(actual[path], bytes, path)
    if (/\.(?:xml|rels|vml)$/.test(path)) xml(actual[path]!)
  }
  for (const path of ['docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml']) {
    assert.ok(actual[path], path)
    assert.ok(!text(actual[path]!).includes(fixtureSecret), path)
  }
  const core = xml(actual['docProps/core.xml']!)
  assert.equal(core.documentElement.children.length, 0)
  const custom = xml(actual['docProps/custom.xml']!)
  assert.equal(custom.documentElement.children.length, 0)
}

for (const format of ['pdf', 'docx', 'xlsx', 'pptx'] as const) {
  test(`${format} normal entry inspects real values, preserves original bytes and independently reparses the output`, async () => {
    const bytes = await factories[format]()
    const original = bytes.slice()
    const upload = await readDocumentFile(new File([new Uint8Array(bytes)], `private.${format}`))
    assert.equal(upload.format, format)
    const before = await inspectDocument(upload.bytes, upload.format)
    assert.ok(before.metadata.some(entry => entry.value.includes(fixtureSecret) && entry.removable))
    const stages: string[] = []
    const result = await removeDocumentMetadata(upload.bytes, format, stage => stages.push(stage))
    assert.deepEqual(stages, ['removing', 'verifying'])
    assert.deepEqual(bytes, original)
    assert.equal(result.verified, true)
    assert.equal(result.status, 'verified')
    const after = await inspectDocument(result.bytes, format)
    assert.equal(after.metadata.filter(entry => entry.removable).length, 0)
    assert.deepEqual(result.remainingFields, after.metadata)
    assert.equal(result.removedFields.length, before.metadata.filter(entry => entry.removable).length)
    assert.ok(result.removedFields.every(entry => !after.metadata.some(candidate => candidate.key === entry.key)))
    if (format !== 'pdf') assertOfficeContent(bytes, result.bytes)
  })
}

test('PDF removes Info and compressed attribute/element XMP without default metadata regeneration', async () => {
  const input = await fixturePdf()
  const before = await inspectDocument(input, 'pdf')
  for (const field of ['title', 'author', 'subject', 'keywords', 'created', 'modified', 'creator', 'producer', 'metadataDate', 'custom', 'trapped']) {
    assert.ok(before.metadata.some(entry => entry.label === field && entry.removable), field)
  }
  assert.ok(before.metadata.some(entry => entry.source === 'PDF Info'))
  assert.ok(before.metadata.some(entry => entry.source === 'PDF XMP'))
  const result = await removeDocumentMetadata(input, 'pdf')
  const document = await PDFDocument.load(result.bytes, { updateMetadata: false })
  assert.equal(document.context.trailerInfo.Info, undefined)
  assert.equal(document.catalog.has(PDFName.of('Metadata')), false)
  assert.equal(document.getAuthor(), undefined)
  assert.equal(document.getProducer(), undefined)
  assert.equal(document.getCreationDate(), undefined)
  assert.equal(document.getPageCount(), 2)
  assert.deepEqual(document.getPages().map(page => [page.getWidth(), page.getHeight(), page.getRotation().angle]), [[612, 792, 0], [400, 300, 90]])
  assert.equal(document.getForm().getTextField('visible-field').getText(), 'Visible form value')
  assert.ok(document.getPage(0).node.Annots()!.size() >= 2)
  const expected = await PDFDocument.load(input, { updateMetadata: false })
  for (const [reference, object] of expected.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.dict.get(PDFName.of('Type')) === PDFName.of('Metadata')) continue
    const actual = document.context.lookup(reference)
    assert.ok(actual instanceof PDFRawStream)
    assert.deepEqual(actual.contents, object.contents, reference.toString())
  }
})

test('PDF keeps unknown XMP, rdf:about and document identifiers with explicit warnings', async () => {
  const packet = fixtureXmp.replace('r:about=""', 'r:about="urn:preserved-identifier"')
    .replace('</r:Description>', '<u:policy xmlns:u="urn:example:policy" r:resource="https://example.com/policy"/></r:Description>')
  const result = await removeDocumentMetadata(await fixturePdf({ xmp: packet }), 'pdf')
  assert.equal(result.verified, true)
  assert.ok(result.warnings.includes('unknownProperties'))
  assert.ok(result.warnings.includes('pdfIdentifiers'))
  assert.ok(result.remainingFields.some(entry => entry.value === 'https://example.com/policy' && !entry.removable))
  assert.ok(result.remainingFields.some(entry => entry.value === 'urn:preserved-identifier' && !entry.removable))
  assert.ok(result.remainingFields.every(entry => !entry.value.includes(fixtureSecret)))
})

test('PDF object-stream inputs preserve page and form structure while removing supported properties', async () => {
  const document = await PDFDocument.load(await fixturePdf(), { updateMetadata: false })
  const input = await document.save({ useObjectStreams: true, updateFieldAppearances: false })
  const result = await removeDocumentMetadata(input, 'pdf')
  assert.equal(result.verified, true)
  const after = await PDFDocument.load(result.bytes, { updateMetadata: false })
  assert.equal(after.context.trailerInfo.Info, undefined)
  assert.equal(after.getPageCount(), 2)
  assert.equal(after.getForm().getTextField('visible-field').getText(), 'Visible form value')
})

test('PDF rejects encryption, signatures, archival/conformance declarations and unsupported XMP', async () => {
  await assert.rejects(() => inspectDocument(encoded('broken.pdf'), 'pdf'), hasCode('invalidPdf'))
  await assert.rejects(async () => inspectDocument(await fixturePdf({ encrypted: true }), 'pdf'), hasCode('encrypted'))
  await assert.rejects(async () => inspectDocument(await fixturePdf({ signed: true }), 'pdf'), hasCode('signed'))
  const unsignedField = await PDFDocument.load(await fixturePdf(), { updateMetadata: false })
  unsignedField.catalog.set(PDFName.of('UnrelatedArray'), unsignedField.context.obj([{ FT: 'Sig' }]))
  await assert.rejects(async () => inspectDocument(await unsignedField.save({ useObjectStreams: false, updateFieldAppearances: false }), 'pdf'), hasCode('signed'))
  for (const namespace of ['http://www.aiim.org/pdfa/ns/id/', 'http://www.npes.org/pdfx/ns/id/']) {
    const packet = fixtureXmp.replace('<r:Description ', `<r:Description xmlns:conformance="${namespace}" `)
    await assert.rejects(async () => inspectDocument(await fixturePdf({ xmp: packet }), 'pdf'), hasCode('compliance'))
  }
  const shapes = ['<unrecognized/>', `<r:RDF xmlns:r="${fixtureRdf}"><r:Bag/></r:RDF>`, '<!DOCTYPE x [<!ENTITY e SYSTEM "https://example.com/">]><x/>']
  for (const packet of shapes) {
    await assert.rejects(async () => inspectDocument(await fixturePdf({ xmp: packet }), 'pdf'), hasCode('unsupportedXmp'))
  }
})

test('PDF rejects shared metadata references and oversized compressed XMP', async () => {
  const document = await PDFDocument.load(await fixturePdf(), { updateMetadata: false })
  document.getPage(0).node.set(PDFName.of('SharedInfo'), document.context.trailerInfo.Info!)
  await assert.rejects(async () => inspectDocument(await document.save({ useObjectStreams: false, updateFieldAppearances: false }), 'pdf'), hasCode('invalidPdf'))
  const oversized = `<x>${'a'.repeat(METADATA_LIMITS.xmlBytes)}</x>`
  await assert.rejects(async () => inspectDocument(await fixturePdf({ xmp: oversized }), 'pdf'), hasCode('tooLarge'))
})

test('DOCX independently opens in mammoth with body, table and image intact', async () => {
  const input = fixtureDocx()
  const result = await removeDocumentMetadata(input, 'docx')
  const before = await mammoth.convertToHtml({ buffer: Buffer.from(input) })
  const after = await mammoth.convertToHtml({ buffer: Buffer.from(result.bytes) })
  assert.equal(after.value, before.value)
  assert.ok(after.value.includes(fixtureText))
  assert.match(after.value, /<table>/)
  assert.match(after.value, /<img[^>]+data:image\/png;base64/)
  const parts = unzipSync(result.bytes)
  assert.deepEqual(parts['word/media/pixel.png'], fixturePng)
  assert.match(text(parts['word/comments.xml']!), /Comment author preserved/)
  assert.match(text(parts['word/document.xml']!), /Revision author preserved/)
})

test('XLSX independently opens in SheetJS with sheets, formulas, scalar values, comments and hidden data intact', async () => {
  const input = fixtureXlsx()
  const result = await removeDocumentMetadata(input, 'xlsx')
  const before = XLSX.read(input, { type: 'array', cellFormula: true, cellStyles: true })
  const after = XLSX.read(result.bytes, { type: 'array', cellFormula: true, cellStyles: true })
  assert.deepEqual(after.SheetNames, before.SheetNames)
  assert.deepEqual(after.Sheets, before.Sheets)
  assert.deepEqual(after.Workbook?.Sheets, before.Workbook?.Sheets)
  assert.equal(after.Sheets.Main!.B2!.f, 'A2*2')
  assert.equal(after.Sheets.Main!.B2!.v, 84)
  assert.equal(after.Workbook?.Sheets?.[1]?.Hidden, 1)
  assert.equal(after.Sheets.Hidden!.A1!.v, 'Hidden content preserved')
  assert.notEqual(after.Props?.Author, fixtureSecret)
  assert.notEqual(after.Props?.Company, fixtureSecret)
  assert.notEqual((after.Custprops as Record<string, unknown> | undefined)?.Owner, fixtureSecret)
})

const typesPath = '[Content_Types].xml'
const workbookRels = 'xl/_rels/workbook.xml.rels'
const binaryType = 'application/vnd.ms-excel.sheet.binary.macroEnabled.main'

function editXlsx(path: string, search: string, replacement: string) {
  return changeFixture(fixtureXlsx(), (parts) => {
    const source = text(parts[path]!)
    assert.ok(source.includes(search), search)
    parts[path] = encoded(source.replace(search, replacement))
  })
}

test('XLSX accepts an unused binary default and preserves dates in an ordinary SheetJS workbook', async () => {
  const workbook = XLSX.utils.book_new()
  const date = new Date(2024, 5, 15)
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([[date, 7, 'Text']]), 'Data')
  workbook.Props = { Author: fixtureSecret }
  const input = new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }))
  const original = input.slice()
  const parts = unzipSync(input)
  assert.ok(text(parts[typesPath]!).includes(`<Default Extension="bin" ContentType="${binaryType}"/>`))
  assert.ok(!Object.keys(parts).some(path => /\.bin$/i.test(path)))
  const result = await removeDocumentMetadata(input, 'xlsx')
  assert.deepEqual(input, original)
  assert.equal(result.verified, true)
  const after = XLSX.read(result.bytes, { type: 'array', cellDates: true })
  assert.deepEqual(XLSX.utils.sheet_to_json(after.Sheets.Data!, { header: 1 }), [[date, 7, 'Text']])
  assert.notEqual(after.Props?.Author, fixtureSecret)
})

test('XLSX uses an explicit part type before a default and never drops the part', async () => {
  const path = 'xl/printerSettings/printerSettings1.bin'
  const input = changeFixture(fixtureXlsx(), (parts) => {
    parts[path] = encoded('inert')
    parts[typesPath] = encoded(text(parts[typesPath]!).replace('</Types>',
      `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.printerSettings"/></Types>`))
  })
  const result = await removeDocumentMetadata(input, 'xlsx')
  assert.equal(result.verified, true)
  assert.deepEqual(unzipSync(result.bytes)[path], encoded('inert'))
})

test('XLSX rejects effective macro defaults, VBA data and XLM parts even without relationships', () => {
  for (const path of ['xl/orphan.BIN', 'xl/vbaProject.bin', 'xl/vbaData.xml', 'xl/intlMacrosheets/sheet1.xml']) {
    const input = changeFixture(fixtureXlsx(), parts => { parts[path] = encoded('<inert/>') })
    assert.throws(() => cleanOffice(input, 'xlsx'), hasCode('macros'), path)
  }
  const nonBinary = changeFixture(fixtureXlsx(), (parts) => {
    parts['xl/orphan.data'] = encoded('inert')
    parts[typesPath] = encoded(text(parts[typesPath]!).replace('application/vnd.openxmlformats-officedocument.model+data', 'application/vnd.ms-office.vbaProject'))
  })
  assert.throws(() => cleanOffice(nonBinary, 'xlsx'), hasCode('macros'))
})

test('XLSX rejects macro-enabled main parts and macro overrides on ordinary filenames', () => {
  const main = editXlsx(typesPath, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml', 'application/vnd.ms-excel.sheet.macroEnabled.main+xml')
  assert.throws(() => cleanOffice(main, 'xlsx'), hasCode('macros'))
  for (const type of ['application/vnd.ms-excel.macrosheet+xml', 'application/vnd.ms-office.vbaProject']) {
    const input = editXlsx(typesPath, 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml', type)
    assert.throws(() => cleanOffice(input, 'xlsx'), hasCode('macros'))
  }
})

test('XLSX refuses macro and signature relationships independently of filenames and types', () => {
  for (const kind of ['vbaProject', 'vbaData', 'xlMacrosheet', 'xlIntlMacrosheet', 'digital-signature/origin']) {
    const input = editXlsx(workbookRels, '</Relationships>',
      `<Relationship Id="extra" Type="http://schemas.microsoft.com/office/2006/relationships/${kind}" Target="styles.xml"/></Relationships>`)
    assert.throws(() => cleanOffice(input, 'xlsx'), hasCode(kind.startsWith('digital') ? 'signed' : 'macros'), kind)
  }
  const signature = editXlsx(typesPath, 'application/xml', 'application/vnd.openxmlformats-package.digital-signature-xmlsignature+xml')
  assert.throws(() => cleanOffice(signature, 'xlsx'), hasCode('signed'))
})

test('XLSX refuses malformed, unresolved and missing internal sheet relationships', () => {
  for (const target of ['missing.xml', '../../outside.xml', '%ZZ', 'https://example.test/sheet.xml']) {
    const input = editXlsx(workbookRels, 'worksheets/sheet1.xml', target)
    assert.throws(() => cleanOffice(input, 'xlsx'), hasCode('unsafeOffice'), target)
  }
  for (const input of [
    editXlsx(workbookRels, 'Id="rId1"', 'Id="rId2"'),
    editXlsx(workbookRels, 'Id="rId1"', 'Id="unlinked"'),
    editXlsx(workbookRels, 'Id="rId1"', 'Id="rId1" TargetMode="External"'),
    changeFixture(fixtureXlsx(), parts => { delete parts['xl/_rels/workbook.xml.rels'] }),
    changeFixture(fixtureXlsx(), parts => { delete parts['_rels/.rels'] }),
  ]) assert.throws(() => cleanOffice(input, 'xlsx'), hasCode('unsafeOffice'))
})

test('XLSX stops on ambiguous declarations, nonexistent overrides and untyped parts', () => {
  for (const declaration of [
    '<Default Extension="BIN" ContentType="application/octet-stream"/>',
    '<Default Extension="bad" ContentType=" "/>',
    '<Default Extension="bad" ContentType="application/xml"><Override PartName="/xl/styles.xml" ContentType="application/vnd.ms-office.vbaProject"/></Default>',
    '<Override PartName="/xl/styles.xml" ContentType="application/xml"/>',
    '<Override PartName="/missing.bin" ContentType="application/octet-stream"/>',
  ]) {
    const input = editXlsx(typesPath, '</Types>', declaration + '</Types>')
    assert.throws(() => cleanOffice(input, 'xlsx'), hasCode('unsafeOffice'), declaration)
  }
  const untyped = changeFixture(fixtureXlsx(), parts => { parts['xl/unknown.part'] = encoded('inert') })
  assert.throws(() => cleanOffice(untyped, 'xlsx'), hasCode('unsafeOffice'))
})

test('PPTX independently parses presentation, slide, layout, master, image and text parts', async () => {
  const input = fixturePptx()
  const result = await removeDocumentMetadata(input, 'pptx')
  const before = unzipSync(input)
  const after = unzipSync(result.bytes)
  const namespace = 'http://schemas.openxmlformats.org/presentationml/2006/main'
  const presentation = xml(after['ppt/presentation.xml']!)
  assert.equal(presentation.getElementsByTagNameNS(namespace, 'sldId').length, 1)
  assert.equal(presentation.getElementsByTagNameNS(namespace, 'sldMasterId').length, 1)
  const slide = xml(after['ppt/slides/slide1.xml']!)
  assert.equal(slide.getElementsByTagNameNS(namespace, 'pic').length, 1)
  assert.ok(slide.documentElement.textContent?.includes(fixtureText))
  for (const path of Object.keys(before).filter(path => path.startsWith('ppt/'))) assert.deepEqual(after[path], before[path], path)
})

test('Office preserves functional extended properties, unknown fields and relative hyperlink bases', async () => {
  const original = changeFixture(fixtureDocx(), (parts) => {
    parts['word/_rels/document.xml.rels'] = encoded(text(parts['word/_rels/document.xml.rels']!).replace('</Relationships>',
      '<Relationship Id="relative" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="notes.html" TargetMode="External"/></Relationships>'))
    parts['docProps/core.xml'] = encoded(text(parts['docProps/core.xml']!).replace('</c:coreProperties>', '<u:owner xmlns:u="urn:unknown">kept</u:owner></c:coreProperties>'))
    parts['customXml/item1.xml'] = encoded('<private>Business data preserved</private>')
  })
  const result = await removeDocumentMetadata(original, 'docx')
  assert.ok(result.warnings.includes('relativeLinks'))
  assert.ok(result.warnings.includes('customXml'))
  assert.ok(result.warnings.includes('unknownProperties'))
  for (const label of ['hyperlinkBase', 'other']) assert.ok(result.remainingFields.some(entry => entry.label === label && !entry.removable), label)
  const before = inspectOffice(original, 'docx')
  for (const entry of before.metadata.filter(entry => !entry.removable)) {
    assert.ok(result.remainingFields.some(after => after.key === entry.key && after.value === entry.value), entry.key)
  }
  const output = unzipSync(result.bytes)
  assert.match(text(output['docProps/app.xml']!), /TitlesOfParts/)
  assert.match(text(output['customXml/item1.xml']!), /Business data preserved/)
})

test('Office rejects wrong extensions, duplicate main parts, untyped property relationships and dangling internal relationships', async () => {
  await assert.rejects(() => inspectDocument(fixtureDocx(), 'xlsx'), hasCode('mismatch'))
  const duplicate = changeFixture(fixtureDocx(), (parts) => {
    parts['word/duplicate.xml'] = parts['word/document.xml']!
    parts['[Content_Types].xml'] = encoded(text(parts['[Content_Types].xml']!).replace('</Types>',
      '<Override PartName="/word/duplicate.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'))
  })
  await assert.rejects(() => inspectDocument(duplicate, 'docx'), hasCode('mismatch'))
  for (const replace of [
    (value: string) => value.replace('Target="docProps/core.xml"', 'Target="word/styles.xml"'),
    (value: string) => value.replace('Target="docProps/custom.xml"', 'Target="missing.xml"'),
    (value: string) => value.replace('Target="docProps/app.xml"', 'Target="https://example.com/app.xml" TargetMode="External"'),
  ]) {
    const input = changeFixture(fixtureDocx(), parts => { parts['_rels/.rels'] = encoded(replace(text(parts['_rels/.rels']!))) })
    await assert.rejects(() => inspectDocument(input, 'docx'), hasCode('unsafeOffice'))
  }
})

test('Office accepts part-relative relationships for root-level parts', async () => {
  const input = changeFixture(fixtureDocx(), (parts) => {
    parts['extra.xml'] = encoded('<data/>')
    parts['_rels/extra.xml.rels'] = encoded('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="image" Type="urn:example:image" Target="word/media/pixel.png"/></Relationships>')
  })
  assert.equal((await removeDocumentMetadata(input, 'docx')).verified, true)
})

test('a ZIP document containing a literal PDF header in its text is still detected as Office', async () => {
  const input = changeFixture(fixtureDocx(), (parts) => {
    parts['word/document.xml'] = encoded(text(parts['word/document.xml']!).replace(fixtureText, '%PDF-1.7 is visible example text'))
  })
  assert.equal(documentFormat('example.docx', input), 'docx')
  assert.equal((await removeDocumentMetadata(input, 'docx')).verified, true)
})

test('Office refuses signatures, VBA, XLM macros and malformed XML', async () => {
  const signature = changeFixture(fixtureDocx(), parts => { parts['_xmlsignatures/sig1.xml'] = encoded('<signature/>') })
  await assert.rejects(() => inspectDocument(signature, 'docx'), hasCode('signed'))
  const vba = changeFixture(fixtureDocx(), parts => { parts['word/vbaProject.bin'] = encoded('macro') })
  await assert.rejects(() => inspectDocument(vba, 'docx'), hasCode('macros'))
  const xlm = changeFixture(fixtureXlsx(), (parts) => {
    parts['xl/macrosheets/sheet1.xml'] = encoded('<worksheet/>')
  })
  await assert.rejects(() => inspectDocument(xlm, 'xlsx'), hasCode('macros'))
  const broken = changeFixture(fixtureDocx(), parts => { parts['word/document.xml'] = encoded('<wrong>') })
  await assert.rejects(() => inspectDocument(broken, 'docx'), hasCode('unsafeXml'))
})

test('all formats handle documents with no remaining supported metadata and consecutive processing', async () => {
  for (const format of ['pdf', 'docx', 'xlsx', 'pptx', 'docx', 'pdf'] as const) {
    const input = await factories[format]()
    const clean = format === 'pdf' ? await cleanPdf(input) : cleanOffice(input, format)
    assert.equal((await inspectDocument(clean, format)).metadata.filter(entry => entry.removable).length, 0)
    const result = await removeDocumentMetadata(clean, format)
    assert.equal(result.verified, true)
    assert.equal(result.removedFields.length, 0)
  }
})

test('output verification rejects readable content mutations and invalid output instead of allowing download', async () => {
  for (const format of ['docx', 'xlsx', 'pptx'] as const) {
    const original = await factories[format]()
    const before = await inspectDocument(original, format)
    const clean = cleanOffice(original, format)
    const damaged = changeFixture(clean, (parts) => {
      const path = format === 'docx' ? 'word/document.xml' : format === 'xlsx' ? 'xl/worksheets/sheet1.xml' : 'ppt/slides/slide1.xml'
      parts[path] = encoded(text(parts[path]!).replace('42', '99'))
    })
    await assert.rejects(() => verifyDocument(original, damaged, before), hasCode('verificationFailed'))
    await assert.rejects(() => verifyDocument(original, encoded('invalid'), before), hasCode('verificationFailed'))
  }
  const original = await fixturePdf()
  const before = await inspectDocument(original, 'pdf')
  const document = await PDFDocument.load(await cleanPdf(original), { updateMetadata: false })
  document.getPage(0).setSize(200, 100)
  const damaged = await document.save({ useObjectStreams: false, updateFieldAppearances: false })
  await assert.rejects(() => verifyDocument(original, damaged, before), hasCode('verificationFailed'))
})

test('an incomplete cleanup exposes remaining supported locations to the independent verifier', async () => {
  const original = await fixturePdf()
  const before = await inspectDocument(original, 'pdf')
  const document = await PDFDocument.load(original, { updateMetadata: false })
  const info = document.context.lookup(document.context.trailerInfo.Info)
  assert.ok(info instanceof PDFDict)
  info.set(PDFName.of('Author'), PDFString.of('still present'))
  const incomplete = await document.save({ useObjectStreams: false, updateFieldAppearances: false })
  const after = await verifyDocument(original, incomplete, before)
  assert.ok(after.metadata.some(entry => entry.removable && entry.label === 'author'))
})

test('upload guards reject empty, oversized, corrupt, unsupported, encrypted Office and disguised files', async () => {
  await assert.rejects(() => readDocumentFile(new File([], 'empty.pdf')), hasCode('empty'))
  await assert.rejects(() => readDocumentFile(new File([new Uint8Array(METADATA_LIMITS.fileBytes + 1)], 'large.pdf')), hasCode('tooLarge'))
  for (const name of ['old.doc', 'macro.docm', 'old.xls', 'macro.xlsm', 'old.ppt', 'macro.pptm', 'text.txt']) {
    assert.throws(() => documentFormat(name, fixtureDocx()), hasCode('unsupported'))
  }
  assert.throws(() => documentFormat('false.pdf', fixtureDocx()), hasCode('mismatch'))
  assert.throws(() => documentFormat('false.docx', encoded('%PDF-1.7')), hasCode('mismatch'))
  assert.throws(() => documentFormat('encrypted.docx', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), hasCode('encrypted'))
  const encryptedOffice = await readFile(new URL('../redaction/fixtures/encrypted.docx', import.meta.url))
  await assert.rejects(() => readDocumentFile(new File([new Uint8Array(encryptedOffice)], 'encrypted.docx')), hasCode('encrypted'))
  await assert.rejects(() => inspectDocument(new Uint8Array([80, 75, 3, 4]), 'docx'), hasCode('unsafeArchive'))
})

test('ZIP limits reject bombs, excessive entries, traversal, duplicate names and CRC corruption', async () => {
  const bomb = zipSync({ 'large.xml': encoded('a'.repeat(2_000_000)) }, { level: 9 })
  await assert.rejects(() => inspectDocument(bomb, 'docx'), hasCode('unsafeArchive'))
  const traversal = zipFixture({ '../outside.xml': '<x/>' })
  await assert.rejects(() => inspectDocument(traversal, 'docx'), hasCode('unsafeArchive'))
  const duplicate = zipFixture({ 'a.xml': '<x/>', 'A.xml': '<x/>' })
  await assert.rejects(() => inspectDocument(duplicate, 'docx'), hasCode('unsafeArchive'))
  const tooMany = zipFixture(Object.fromEntries(Array.from({ length: 2049 }, (_, index) => [`part${index}.xml`, '<x/>'])))
  await assert.rejects(() => inspectDocument(tooMany, 'docx'), hasCode('unsafeArchive'))
  const corrupt = fixtureDocx().slice()
  const view = new DataView(corrupt.buffer, corrupt.byteOffset, corrupt.byteLength)
  const dataOffset = 30 + view.getUint16(26, true) + view.getUint16(28, true)
  corrupt[dataOffset] = corrupt[dataOffset]! ^ 1
  await assert.rejects(() => inspectDocument(corrupt, 'docx'), hasCode('unsafeArchive'))
})

test('XML rejects external entities, includes, malformed tags and excessive depth or properties', () => {
  for (const value of [
    '<!DOCTYPE x [<!ENTITY secret SYSTEM "file:///private">]><x>&secret;</x>',
    '<?xml-stylesheet href="https://example.com/"/><x/>',
    '<x xmlns:include="http://www.w3.org/2001/XInclude"><include:include href="file:///private"/></x>',
    '<x><y></x>',
    '<?xml version="1.0" encoding="UTF-16"?><x/>',
  ]) assert.throws(() => parseMetadataXml(encoded(value)), hasCode('unsafeXml'))
  assert.throws(() => parseMetadataXml(encoded('<x>'.repeat(65) + '</x>'.repeat(65))), hasCode('tooLarge'))
  const many = changeFixture(fixtureDocx(), (parts) => {
    parts['docProps/core.xml'] = encoded(`<c:coreProperties xmlns:c="http://schemas.openxmlformats.org/package/2006/metadata/core-properties">${'<c:revision>1</c:revision>'.repeat(2049)}</c:coreProperties>`)
  })
  assert.throws(() => inspectOffice(many, 'docx'), hasCode('tooLarge'))
})

test('UTF-16 properties are safely re-encoded and parser failures expose only fixed error codes', async () => {
  const input = changeFixture(fixtureDocx(), (parts) => {
    const core = `<?xml version="1.0" encoding="UTF-16"?>${text(parts['docProps/core.xml']!)}`
    parts['docProps/core.xml'] = new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(core, 'utf16le')]))
  })
  const result = await removeDocumentMetadata(input, 'docx')
  assert.equal(result.verified, true)
  assert.match(text(unzipSync(result.bytes)['docProps/core.xml']!), /encoding="UTF-8"/)
  assert.equal(publicMetadataError(new Error(`Parser printed ${fixtureSecret}`)), 'failed')
  assert.equal(publicMetadataError(new MetadataError('unsafeXml')), 'unsafeXml')
})
