import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { defaultRedactionOptions } from './types'
import { prepareFile, scanDocument, exportDocument } from './file-adapters'
import { readOfficeZip, writeOfficeZip } from './file-adapters/archive'
import { docxTextSegments } from './file-adapters/docx'

import { fixtureDocx } from './fixtures/builders'

const options = defaultRedactionOptions()
test('DOCX detects across runs, tables, headers, footers and notes; rebuild removes unreviewed parts', async () => {
  const doc = await prepareFile(new File([fixtureDocx() as Uint8Array<ArrayBuffer>], 'real.docx'))
  const scan = scanDocument(doc, options)
  assert.equal(scan.matches.length, 6)
  await assert.rejects(() => exportDocument(doc, scan.matches, {}, options, false), /confirmationRequired/)
  const result = await exportDocument(doc, scan.matches, {}, options, true)
  const parts = readOfficeZip(result.bytes)
  assert.equal(parts.size, 3)
  const xml = [...parts.values()].map(value => new TextDecoder().decode(value)).join('')
  for (const secret of ['fictional@', 'header@example.com', '13800138000', 'fictional-hidden-secret']) assert.ok(!xml.includes(secret))
  assert.ok(xml.includes('<w:b/>'))
  assert.ok(xml.includes('<w:tbl>'))
  assert.equal(docxTextSegments(result.bytes).filter(text => text === '[REDACTED]').length, 6)
})

test('real repository Word output is accepted and a generated output reopens independently', async () => {
  const original = new Uint8Array(await readFile(new URL('../file-text/fixtures/sample.docx', import.meta.url)))
  const doc = await prepareFile(new File([original], 'word.docx'))
  const result = await exportDocument(doc, scanDocument(doc, options).matches, {}, options, true)
  const mammoth = await import('mammoth/mammoth.browser.js')
  const reopened = await mammoth.default.extractRawText({ arrayBuffer: result.bytes.slice().buffer as ArrayBuffer })
  assert.ok(reopened.value.length)
})

test('ZIP bombs, corrupt records and malicious XML cannot be exported', async () => {
  const valid = fixtureDocx(), corrupt = valid.slice()
  corrupt[50] = (corrupt[50] ?? 0) ^ 255
  assert.throws(() => readOfficeZip(corrupt))
  const parts = readOfficeZip(valid)
  const original = Object.fromEntries([...parts].map(([name, value]) => [name, new TextDecoder().decode(value)]))
  original['word/document.xml'] = '<!DOCTYPE x [<!ENTITY x SYSTEM "https://example.invalid/never-fetch">]><x>&x;</x>'
  await assert.rejects(() => prepareFile(new File([writeOfficeZip(original) as Uint8Array<ArrayBuffer>], 'malicious.docx')))
  const bomb = valid.slice(), view = new DataView(bomb.buffer)
  for (let i = 0; i < bomb.length - 46; i++) if (view.getUint32(i, true) === 0x02014b50) { view.setUint32(i + 24, 0xffffffff, true); break }
  assert.throws(() => readOfficeZip(bomb))
})

test('real Word binary DOC converts only after confirmation and never disguises DOCX as DOC', async () => {
  const bytes = new Uint8Array(await readFile(new URL('./fixtures/sample.doc', import.meta.url)))
  assert.deepEqual([...bytes.slice(0, 8)], [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  const doc = await prepareFile(new File([bytes], 'real.doc'))
  const scan = scanDocument(doc, options)
  assert.equal(scan.matches.length, 5)
  assert.equal(scan.outputFormat, 'docx')
  await assert.rejects(() => exportDocument(doc, scan.matches, {}, options, false), /confirmationRequired/)
  const result = await exportDocument(doc, scan.matches, {}, options, true)
  assert.equal(result.mime, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  const text = docxTextSegments(result.bytes).join('\n')
  for (const secret of ['fictional@example.com', '13800138000', 'fictional-test-password']) assert.ok(!text.includes(secret))
  assert.ok(text.includes('中文 Unicode 😀'))
})

test('real password-protected Office files are rejected without extracting or exporting content', async () => {
  for (const format of ['doc', 'docx', 'xls', 'xlsx']) {
    const bytes = new Uint8Array(await readFile(new URL(`./fixtures/encrypted.${format}`, import.meta.url)))
    await assert.rejects(() => prepareFile(new File([bytes], `encrypted.${format}`)), /encrypted/)
  }
})
