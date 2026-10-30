import assert from 'node:assert/strict'
import test from 'node:test'
import * as XLSX from 'xlsx'
import { defaultRedactionOptions } from './types'
import { prepareFile, scanDocument, exportDocument } from './file-adapters'
import { readOfficeZip, writeOfficeZip } from './file-adapters/archive'

import { fixtureSpreadsheet } from './fixtures/builders'

const options = defaultRedactionOptions()
for (const format of ['xlsx', 'xls'] as const) test(`${format}: real workbook, hidden sheets, locations, Keep, scalar types and safe rebuild`, async () => {
  const bytes = fixtureSpreadsheet(format)
  assert.deepEqual([...bytes.slice(0, format === 'xls' ? 4 : 2)], format === 'xls' ? [0xd0, 0xcf, 0x11, 0xe0] : [0x50, 0x4b])
  const doc = await prepareFile(new File([bytes as Uint8Array<ArrayBuffer>], `real.${format}`))
  const scan = scanDocument(doc, options)
  assert.equal(scan.matches.length, 5)
  assert.ok(scan.matches.some(match => match.location?.sheet === 'Hidden' && match.location?.cell === 'A1'))
  assert.ok(scan.warnings.includes('hiddenSheets'))
  const keep = scan.matches.find(match => match.location?.cell === 'A2')!
  const result = await exportDocument(doc, scan.matches, { [keep.id]: 'keep' }, options, true)
  const actual = XLSX.read(result.bytes, { type: 'array', cellFormula: true })
  assert.equal(actual.Sheets.Main!.A2!.v, 'fictional@example.com')
  assert.equal(actual.Sheets.Main!.B2!.v, '[REDACTED]')
  assert.equal(actual.Sheets.Main!.A3!.v, 42)
  assert.equal(actual.Sheets.Main!.B3!.v, true)
  assert.equal(actual.Sheets.Hidden!.A1!.v, '[REDACTED]')
  assert.equal(actual.Workbook!.Sheets![1]!.Hidden, 1)
  assert.equal(actual.Sheets.Main!.C1!.f, undefined)
  assert.equal(actual.Sheets.Main!.A2!.c, undefined)
  assert.equal(actual.Sheets.Main!.A2!.l, undefined)
  assert.ok(!actual.Workbook?.Names?.length)
  assert.notEqual(actual.Props?.Author, 'fictional-property-secret')
  if (format === 'xlsx') {
    const all = [...readOfficeZip(result.bytes).values()].map(value => new TextDecoder().decode(value)).join('')
    for (const secret of ['fictional-comment-secret', 'fictional-link-secret', 'fictional-name-secret', 'fictional-property-secret', 'hidden@example.com']) assert.ok(!all.includes(secret))
  }
  else {
    const latin = new TextDecoder().decode(result.bytes), wide = new TextDecoder('utf-16le').decode(result.bytes)
    for (const secret of ['fictional-comment-secret', 'fictional-link-secret', 'fictional-name-secret', 'fictional-property-secret', 'hidden@example.com']) assert.ok(!latin.includes(secret) && !wide.includes(secret))
  }
})

test('spreadsheet content validation refuses renamed text, fake ZIP and excessive sparse ranges', async () => {
  await assert.rejects(() => prepareFile(new File(['email,phone'], 'fake.xls')))
  await assert.rejects(() => prepareFile(new File(['PK\x03\x04'], 'fake.xlsx')))
  const valid = fixtureSpreadsheet('xlsx')
  const entries = Object.fromEntries([...readOfficeZip(valid)].map(([name, value]) => [name, new TextDecoder().decode(value)]))
  entries['xl/worksheets/sheet1.xml'] = entries['xl/worksheets/sheet1.xml']!.replace('</sheetData>', '<row r="1048576"><c r="XFD1048576" t="inlineStr"><is><t>far</t></is></c></row></sheetData>')
  await assert.rejects(() => prepareFile(new File([writeOfficeZip(entries) as Uint8Array<ArrayBuffer>], 'sparse.xlsx')), /tooLarge/)
  const bad = valid.slice(); bad[0] = 0
  await assert.rejects(() => prepareFile(new File([bad], 'corrupt.xlsx')))
})
