/**
 * Regenerates the generated fixtures in this folder.
 *
 *   node app/processing/file-text/fixtures/generate.mjs
 *
 * Only `sample.pdf`, `scanned.pdf` and `rich.docx` come from here; `sample.txt`
 * and `sample.md` are authored by hand and `sample.doc` / `sample.docx` are real
 * Word output (see README.md). Run this only when a fixture has to change, and
 * update the expected numbers in the tests afterwards.
 */
import { writeFile } from 'node:fs/promises'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const here = new URL('./', import.meta.url)

/* ---------------------------------------------------------------- sample.pdf */

async function buildSamplePdf() {
  const pdf = await PDFDocument.create()
  pdf.setTitle('File Word Counter fixture')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const lines = [
    [
      'File Word Counter fixture',
      'This document exists so the PDF parser test has a real text layer.',
      'It contains three pages with plain sentences and a few numbers: 1, 2, 3.',
    ],
    [
      'The second page repeats the shape of the first.',
      'Word counting must ignore the layout and read only the text layer.',
    ],
    [
      'The third page closes the document.',
      'Total pages: 3. Total sentences: 9. Total paragraphs: 3.',
    ],
  ]
  for (const pageLines of lines) {
    const page = pdf.addPage([420, 260])
    pageLines.forEach((line, index) => {
      page.drawText(line, { x: 32, y: 210 - index * 26, size: 12, font, color: rgb(0.1, 0.12, 0.16) })
    })
  }
  return pdf.save()
}

/* --------------------------------------------------------------- scanned.pdf */

/**
 * An image-only page: a rectangle and a vector drawing, no text operators at
 * all. This is what a scanned PDF looks like to a text-layer extractor.
 */
async function buildScannedPdf() {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([300, 200])
  page.drawRectangle({ x: 20, y: 20, width: 260, height: 160, color: rgb(0.92, 0.93, 0.95) })
  page.drawRectangle({ x: 60, y: 60, width: 180, height: 20, color: rgb(0.2, 0.2, 0.2) })
  page.drawRectangle({ x: 60, y: 100, width: 120, height: 20, color: rgb(0.2, 0.2, 0.2) })
  return pdf.save()
}

/* --------------------------------------------------------------- rich.docx  */

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  return value >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** Minimal ZIP writer. Stored entries only, which is enough for a `.docx`. */
function zip(entries) {
  const locals = []
  const central = []
  let offset = 0
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8')
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    locals.push(local, nameBytes, data)

    const record = Buffer.alloc(46)
    record.writeUInt32LE(0x02014b50, 0)
    record.writeUInt16LE(20, 4)
    record.writeUInt16LE(20, 6)
    record.writeUInt16LE(0x0800, 8)
    record.writeUInt16LE(0, 10)
    record.writeUInt32LE(crc, 16)
    record.writeUInt32LE(data.length, 20)
    record.writeUInt32LE(data.length, 24)
    record.writeUInt16LE(nameBytes.length, 28)
    record.writeUInt32LE(offset, 42)
    central.push(record, nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const centralSize = central.reduce((total, buffer) => total + buffer.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, ...central, end])
}

const DOCX_CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/_rels/document.xml.rels" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.relationships"/>
</Types>`

const DOCX_ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

const DOCX_DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://example.com/docs" TargetMode="External"/>
</Relationships>`

const paragraph = (text, properties = '') => `<w:p>${properties}<w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`
const heading = text => paragraph(text, '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>')
const listItem = text => paragraph(text, '<w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr>')

/** A run carrying a hyperlink, to prove link text survives and its URL does not count. */
const linkParagraph = label => `<w:p><w:hyperlink r:id="rId9"><w:r><w:t xml:space="preserve">${label}</w:t></w:r></w:hyperlink></w:p>`

const table = rows => `<w:tbl>${rows.map(cells => `<w:tr>${cells.map(cell => `<w:tc>${paragraph(cell)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`

const DOCX_DOCUMENT = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${heading('Release Notes')}
    ${paragraph('Version 2 ships two fixes and one new feature.')}
    ${heading('Fixes')}
    ${listItem('The export button no longer fails on empty tables.')}
    ${listItem('Chinese text is measured by Han characters.')}
    ${heading('Details')}
    ${table([['Field', 'Value'], ['Words', 'two hundred'], ['Pages', 'three']])}
    ${paragraph('Full changelog:')}
    ${linkParagraph('Read the full changelog')}
  </w:body>
</w:document>`

async function buildRichDocx() {
  return zip([
    { name: '[Content_Types].xml', data: Buffer.from(DOCX_CONTENT_TYPES, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(DOCX_ROOT_RELS, 'utf8') },
    { name: 'word/_rels/document.xml.rels', data: Buffer.from(DOCX_DOC_RELS, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(DOCX_DOCUMENT, 'utf8') },
  ])
}

/* ------------------------------------------------------------------- output */

const outputs = [
  ['sample.pdf', await buildSamplePdf()],
  ['scanned.pdf', await buildScannedPdf()],
  ['rich.docx', await buildRichDocx()],
]
for (const [name, bytes] of outputs) {
  await writeFile(new URL(name, here), bytes)
  console.log(`${name}: ${bytes.length} bytes`)
}
