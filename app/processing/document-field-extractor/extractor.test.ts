import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { docFixture, fixtureDocx, fixtureExcel, fixturePdf, redactorFixture, viewerFixture } from './fixtures'
import { fieldJson, matchFields, resolveField } from './match'
import { parseLocalDocument, selectedFormat } from './parse'
import { parsePdfDocument } from './pdf'
import { ExtractorError, limits, type FieldConfig, type FieldScope } from './types'

const all = { kind: 'document' } as const
const main = { kind: 'sheet', sheet: 'Main' } as const
const field = (label: string, options: Partial<FieldConfig> = {}): FieldConfig => ({
  label, key: label, aliases: [], mode: 'exact', scope: all, ...options,
})
const reference = (address: string, scope: FieldScope = all) => field(address, { mode: 'reference', reference: address, scope })

for (const format of ['doc', 'docx'] as const) {
  test(`${format}: body, standalone labels and table adjacency preserve source locations`, async () => {
    const document = await parseLocalDocument(format, format === 'doc' ? readFileSync(docFixture) : fixtureDocx())
    assert.ok('blocks' in document)
    assert.equal(document.blocks.filter(block => block.kind === 'table').length, 2)
    const result = matchFields(document, [field('Client'), field('Order ID'), field('Invoice No'), field('Country')])
    assert.deepEqual(result.map(item => item.value), ['Northwind', 'ORDER-512', 'INV-001', 'Canada'])
    assert.deepEqual(result[0]?.source, { kind: 'paragraph', paragraph: 1, line: 1 })
    assert.deepEqual(result[2]?.source, { kind: 'wordCell', table: 1, row: 1, column: 2 })
    assert.deepEqual(result[3]?.source, { kind: 'wordCell', table: 2, row: 2, column: 1 })
  })
}

test('reads Microsoft Word-authored DOC text without restoring tracked deletions', async () => {
  const document = await parseLocalDocument('doc', viewerFixture('sample.doc'))
  assert.ok('blocks' in document)
  const text = document.blocks.flatMap(block => block.kind === 'paragraph' ? [block.text] : []).join('\n')
  assert.match(text, /😀 ∀/)
  assert.match(text, /should be included/)
  assert.doesNotMatch(text, /should not be included/)
})

test('DOCX with only whitespace reports that there is no readable body text', async () => {
  const parts = unzipSync(fixtureDocx())
  const name = 'word/document.xml'
  parts[name] = strToU8(strFromU8(parts[name]!).replace(/<w:t>[^<]*<\/w:t>/g, '<w:t xml:space="preserve"> </w:t>'))
  await assert.rejects(parseLocalDocument('docx', zipSync(parts)), { message: 'noText' })
})

for (const format of ['xls', 'xlsx'] as const) {
  test(`${format}: real workbook reads multiple sheets, right/below neighbors, and explicit addresses`, async () => {
    const document = await parseLocalDocument(format, fixtureExcel(format))
    assert.ok('sheets' in document)
    assert.deepEqual(document.sheets.map(sheet => sheet.name), ['Main', 'Q1 O\'Brien'])
    const result = matchFields(document, [
      field('Invoice No', { scope: main, direction: 'right' }),
      field('Country', { direction: 'below' }),
      reference('\'Q1 O\'\'Brien\'!$B$1'),
      reference('a4', main),
      reference('Main!A12'),
    ])
    assert.deepEqual(result.map(item => item.value), ['INV-001', 'Canada', 'INV-002', 'Canada', 'Amount'])
    assert.deepEqual(result[1]?.source, { kind: 'excel', sheet: 'Main', address: 'A4', row: 4, column: 1 })
    assert.deepEqual(result[2]?.source, { kind: 'excel', sheet: 'Q1 O\'Brien', address: 'B1', row: 1, column: 2 })
  })

  test(`${format}: file values preserve blanks, 0, false, dates and saved formulas as strings or null`, async () => {
    const document = await parseLocalDocument(format, fixtureExcel(format))
    const result = matchFields(document, ['Main!E12', 'Main!B12', 'Main!C12', 'Main!B14', 'Main!B13'].map(address => reference(address)))
    assert.deepEqual(result.map(item => [item.status, item.value]), [
      ['missing', null], ['matched', '0'], ['matched', 'false'], ['matched', '2024-01-15'], ['matched', '7'],
    ])
    assert.deepEqual(result[0]?.source, { kind: 'excel', sheet: 'Main', address: 'E12', row: 12, column: 5 })
    assert.deepEqual(JSON.parse(fieldJson(result)!), { 'Main!E12': null, 'Main!B12': '0', 'Main!C12': 'false', 'Main!B14': '2024-01-15', 'Main!B13': '7' })
  })

  test(`${format}: merged label edges and target cells resolve to real anchors`, async () => {
    const document = await parseLocalDocument(format, fixtureExcel(format))
    const result = matchFields(document, [
      field('Merged', { direction: 'right' }), field('Vertical', { direction: 'below' }), reference('Main!D8'),
    ])
    assert.deepEqual(result.map(item => item.value), ['MERGE-4', 'BELOW-9', 'MERGE-4'])
    assert.deepEqual(result[2]?.source, { kind: 'excel', sheet: 'Main', address: 'C8', row: 8, column: 3 })
  })

  test(`${format}: sheet duplicates, Auto Detect conflicts and duplicate column headers wait for explicit review`, async () => {
    const document = await parseLocalDocument(format, fixtureExcel(format))
    const result = matchFields(document, [
      field('Invoice No'),
      field('Choices', { direction: 'auto' }),
      field('Account', { mode: 'header', headerRow: 5, targetRow: 6, scope: main }),
      field('Account', { key: 'row7', mode: 'header', headerRow: 5, targetRow: 7, scope: main }),
    ])
    assert.deepEqual(result.map(item => item.status), ['ambiguous', 'ambiguous', 'ambiguous', 'matched'])
    assert.deepEqual(result.slice(0, 3).map(item => item.candidates.map(candidate => candidate.value)), [
      ['INV-001', 'INV-002'], ['Right', 'Below'], ['Northwind', 'Other account'],
    ])
    assert.equal(fieldJson(result), null)
    assert.deepEqual(JSON.parse(fieldJson(result.map(item => resolveField(item, 1)))!), {
      'Invoice No': 'INV-002', 'Choices': 'Below', 'Account': 'Other account', 'row7': 'Forward',
    })
  })
}

test('XLSX uncalculated formulas and saved errors are distinguishable from saved 0 and false', async () => {
  const document = await parseLocalDocument('xlsx', fixtureExcel('xlsx'))
  const results = matchFields(document, ['Main!C13', 'Main!D13', 'Main!F13', 'Main!G13'].map(address => reference(address)))
  assert.deepEqual(results.map(item => [item.status, item.value, item.issue]), [
    ['error', null, 'formulaUnavailable'],
    ['error', null, 'cellError'],
    ['matched', '0', undefined],
    ['matched', 'false', undefined],
  ])
})

test('XLSX distinguishes saved text and an explicitly saved empty string from absent caches', async () => {
  const parts = unzipSync(fixtureExcel('xlsx'))
  const name = 'xl/worksheets/sheet1.xml'
  parts[name] = strToU8(strFromU8(parts[name]!).replace(/(<row r="13"[^>]*>[\s\S]*?)(<\/row>)/,
    '$1<c r="H13" t="str"><f>"later"</f><v>saved text</v></c><c r="I13" t="str"><f>""</f><v/></c><c r="J13" t="str"><f>""</f></c>$2'))
  const document = await parseLocalDocument('xlsx', zipSync(parts))
  const results = matchFields(document, ['Main!H13', 'Main!I13', 'Main!J13'].map(address => reference(address)))
  assert.deepEqual(results.map(item => [item.status, item.value, item.issue]), [
    ['matched', 'saved text', undefined], ['missing', null, undefined], ['error', null, 'formulaUnavailable'],
  ])
})

test('XLSX ignores formatted empty cells and rejects invalid formula cache values without expanding the sheet dimensions', async () => {
  const parts = unzipSync(fixtureExcel('xlsx'))
  const name = 'xl/worksheets/sheet1.xml'
  const sheet = strFromU8(parts[name]!)
    .replace(/<dimension ref="[^"]+"/, '<dimension ref="A1:XFD1048576"')
    .replace(/(<row r="12"[^>]*>[\s\S]*?)(<\/row>)/, '$1<c r="E12" t="b"/>$2')
    .replace(/(<c r="B13"[^>]*>[\s\S]*?<v>)7(<\/v>)/, '$17invalid$2')
  parts[name] = strToU8(sheet)
  const document = await parseLocalDocument('xlsx', zipSync(parts))
  assert.ok('sheets' in document)
  assert.ok(document.sheets[0]!.cells.size < 40)
  assert.deepEqual(matchFields(document, [reference('Main!E12'), reference('Main!B13')]).map(item => [item.status, item.issue]), [
    ['missing', undefined], ['error', 'formulaUnavailable'],
  ])
})

test('invalid sheet, reference, row bounds and header selection give field errors', async () => {
  const document = await parseLocalDocument('xls', fixtureExcel('xls'))
  const result = matchFields(document, [
    reference('Unknown!A1'), reference('Main!IW1'), reference('Main!A65537'), reference('A1'),
    reference('Q1 O\'Brien!B1', main), field('Code', { mode: 'header', headerRow: 5, targetRow: 5 }),
    field('Country', { scope: { kind: 'sheet', sheet: 'Unknown' } }),
  ])
  assert.deepEqual(result.map(item => item.issue), [...Array.from({ length: 5 }, () => 'invalidReference'), 'invalidRows', 'invalidScope'])
})

test('PDF retains the page and text block and searches within the selected page', async () => {
  const document = await parsePdfDocument(await fixturePdf())
  const result = matchFields(document, [
    field('Invoice No'), field('Invoice No', { key: 'page2', scope: { kind: 'page', page: 2 } }), field('Country'),
  ])
  assert.deepEqual(result.map(item => item.status), ['ambiguous', 'matched', 'matched'])
  assert.deepEqual(result.slice(1).map(item => item.source), [{ kind: 'pdf', page: 2, block: 1 }, { kind: 'pdf', page: 2, block: 3 }])
  assert.deepEqual(result.slice(1).map(item => item.value), ['INV-002', 'Canada'])
  await assert.rejects(parsePdfDocument(viewerFixture('scanned.pdf')), { message: 'noText' })
})

test('TXT and both Markdown extensions retain source line numbers and support exact, contains, and alternate labels', async () => {
  const text = (value: string) => new TextEncoder().encode(value)
  for (const name of ['test.txt', 'test.md', 'test.markdown']) {
    const file = new File([text(name.endsWith('.txt') ? 'Heading\r\n\r\nOrder reference：XYZ\r\n' : '# Heading\n<!-- note\nnote -->\n**Order reference：** XYZ')], name)
    const format = selectedFormat(file)
    assert.ok(format === 'txt' || format === 'md')
    const doc = await parseLocalDocument(format, new Uint8Array(await file.arrayBuffer()))
    const result = matchFields(doc, [
      field('Order', { key: 'exact' }), field('Order', { key: 'contains', mode: 'contains' }),
      field('Reference', { key: '__proto__', aliases: ['Order reference'] }),
    ])
    assert.deepEqual(result.map(item => item.value), [null, 'XYZ', 'XYZ'])
    assert.deepEqual(result[2]?.source, { kind: 'line', line: format === 'txt' ? 3 : 4 })
    assert.equal(Object.getOwnPropertyDescriptor(JSON.parse(fieldJson(result)!), '__proto__')?.value, 'XYZ')
    assert.throws(() => matchFields(doc, [field('Exact'), field(' exact ', { key: 'Exact ' })]), { message: 'invalidFields' })
  }
})

test('validates real file types, enforces size limits, and refuses password-protected Office files', async () => {
  for (const format of ['doc', 'docx', 'xls', 'xlsx'] as const) {
    await assert.rejects(parseLocalDocument(format, Uint8Array.of(1, 2, 3)), { message: 'invalidFile' })
    await assert.rejects(parseLocalDocument(format, redactorFixture(`encrypted.${format}`)), { message: 'encrypted' })
  }
  await assert.rejects(parseLocalDocument('doc', fixtureDocx()), { message: 'invalidFile' })
  await assert.rejects(parseLocalDocument('xlsx', fixtureExcel('xls')), { message: 'invalidFile' })
  await assert.rejects(parseLocalDocument('txt', fixtureDocx()), { message: 'invalidFile' })
  await assert.rejects(parseLocalDocument('txt', Uint8Array.of(0, 255)), { message: 'invalidFile' })
  await assert.rejects(parseLocalDocument('txt', new Uint8Array(limits.bytes + 1)), { message: 'tooLarge' })
  assert.throws(() => selectedFormat(new File(['text'], 'file.csv')), ExtractorError)
})
