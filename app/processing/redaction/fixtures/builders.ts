import * as XLSX from 'xlsx'
import { readOfficeZip, writeOfficeZip } from '../file-adapters/archive'
import { buildTextDocx } from '../file-adapters/docx'
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'

export function fixtureDocx(): Uint8Array {
  const base = readOfficeZip(buildTextDocx(['seed']))
  const parts = Object.fromEntries([...base].map(([key, value]) => [key, new TextDecoder().decode(value)]))
  parts['word/document.xml'] = `<w:document xmlns:w="${W}"><w:body><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>fictional@</w:t></w:r><w:r><w:t>example.com</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>13800138000</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:instrText>fictional-hidden-secret</w:instrText><w:t>Visible</w:t></w:r></w:p></w:body></w:document>`
  parts['word/header1.xml'] = `<w:hdr xmlns:w="${W}"><w:p><w:r><w:t>header@example.com</w:t></w:r></w:p></w:hdr>`
  parts['word/footer1.xml'] = `<w:ftr xmlns:w="${W}"><w:p><w:r><w:t>footer@example.com</w:t></w:r></w:p></w:ftr>`
  parts['word/footnotes.xml'] = `<w:footnotes xmlns:w="${W}"><w:footnote w:id="1"><w:p><w:r><w:t>footnote@example.com</w:t></w:r></w:p></w:footnote></w:footnotes>`
  parts['word/endnotes.xml'] = `<w:endnotes xmlns:w="${W}"><w:endnote w:id="1"><w:p><w:r><w:t>endnote@example.com</w:t></w:r></w:p></w:endnote></w:endnotes>`
  parts['word/comments.xml'] = '<comments>fictional-hidden-secret</comments>'
  parts['docProps/core.xml'] = '<properties>fictional-hidden-secret</properties>'
  parts['word/_rels/document.xml.rels'] = '<Relationships><Relationship Target="https://example.invalid/fictional-hidden-secret"/></Relationships>'
  return writeOfficeZip(parts)
}

export function fixtureSpreadsheet(format: 'xlsx' | 'xls'): Uint8Array {
  const book = XLSX.utils.book_new()
  const main = XLSX.utils.aoa_to_sheet([['Email', 'Phone'], ['fictional@example.com', '13800138000'], [42, true]])
  main.C1 = { t: 's', v: 'cached@example.com', f: '"cached@example.com"' }
  main.A2!.c = [{ a: 'fictional', t: 'fictional-comment-secret' }]
  main.A2!.l = { Target: 'https://example.invalid/fictional-link-secret' }
  main['!ref'] = 'A1:C3'
  XLSX.utils.book_append_sheet(book, main, 'Main')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['hidden@example.com', '4111111111111111']]), 'Hidden')
  book.Workbook = { Sheets: [{ name: 'Main', Hidden: 0 }, { name: 'Hidden', Hidden: 1 }], Names: [{ Name: 'SecretName', Ref: '"fictional-name-secret"' }] }
  book.Props = { Author: 'fictional-property-secret' }
  return new Uint8Array(XLSX.write(book, { type: 'array', bookType: format === 'xls' ? 'biff8' : 'xlsx', compression: false }))
}

