import { readFileSync } from 'node:fs'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import * as XLSX from 'xlsx'
import { writeOfficeZip } from '../redaction/file-adapters/archive'
import { W } from '../redaction/file-adapters/xml'
import type { ExcelFormat } from './types'

export const fixtureMark = 'webify-fixture-contents-49d3'
export const docFixture = new URL('./fixtures/word97-table.doc', import.meta.url)
export const viewerFixture = (name: string) => readFileSync(new URL(`../file-text/fixtures/${name}`, import.meta.url))
export const redactorFixture = (name: string) => readFileSync(new URL(`../redaction/fixtures/${name}`, import.meta.url))

export const wordBodyHtml = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body><p>Client: Northwind</p><p>Order ID</p><p>ORDER-512</p><table border="1"><tr><td>Invoice No</td><td>INV-001</td></tr></table><p>Delivery</p><table border="1"><tr><td>Country</td></tr><tr><td>Canada</td></tr></table></body></html>'

export function fixtureDocx() {
  const paragraph = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`
  const table = (rows: string[][]) => `<w:tbl>${rows.map(row => `<w:tr>${row.map(text => `<w:tc>${paragraph(text)}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`
  const body = paragraph('Client: Northwind') + paragraph('Order ID') + paragraph('ORDER-512') + table([['Invoice No', 'INV-001']])
    + paragraph('Delivery') + table([['Country'], ['Canada']])
  return writeOfficeZip({
    '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<w:document xmlns:w="${W}"><w:body>${body}<w:sectPr/></w:body></w:document>`,
  })
}

export function fixtureExcel(format: ExcelFormat) {
  const book = XLSX.utils.book_new()
  const main = XLSX.utils.aoa_to_sheet([
    ['Invoice No', 'INV-001'],
    [],
    ['Country'],
    ['Canada'],
    ['Code', 'Account', 'Account'],
    ['REF-2', 'Northwind', 'Other account'],
    ['REF-3', 'Forward'],
    ['Merged', null, 'MERGE-4'],
    [null, null, null, null, 'Vertical'],
    [null, null, null, null],
    [null, null, null, null, 'BELOW-9'],
    ['Amount', 0, false],
    ['Formula', 7, null, null, null, 0, false],
    ['Date', 45306],
    ['Choices', 'Right'],
    ['Below'],
    [fixtureMark, '<b>read as text</b>'],
  ])
  main['!merges'] = [XLSX.utils.decode_range('A8:B8'), XLSX.utils.decode_range('C8:D8'), XLSX.utils.decode_range('E9:E10')]
  main.B14.z = 'yyyy-mm-dd'
  main.B17.l = { Target: 'https://fixture.invalid/excel-external-link' }
  main.B13.f = '1+2'
  main.F13.f = '1+2'
  main.G13.f = '1+2'
  main.D13 = { t: 'e', v: 7 }
  if (format === 'xlsx') main.C13 = { t: 'n', f: '1+2' }
  else {
    const cell = main.B13 as XLSX.CellObject & { bf: number[] }
    cell.bf = [3, 0, 0x1e, 3, 0]
  }
  XLSX.utils.book_append_sheet(book, main, 'Main')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Invoice No', 'INV-002'], [], ['Secret', fixtureMark]]), 'Q1 O\'Brien')
  return new Uint8Array(XLSX.write(book, { type: 'array', bookType: format === 'xls' ? 'biff8' : 'xlsx', compression: true }))
}

export async function fixturePdf() {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  pdf.addPage().drawText('Invoice No: INV-001', { x: 40, y: 720, font })
  const page = pdf.addPage()
  page.drawText('Invoice No: INV-002', { x: 40, y: 720, font })
  page.drawText('Country', { x: 40, y: 690, font })
  page.drawText('Canada', { x: 40, y: 660, font })
  return await pdf.save()
}
