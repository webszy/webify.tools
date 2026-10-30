import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as XLSX from 'xlsx'
import { applyRedactions, detectSensitiveData, validateRedactedText } from './engine'
import { processTextTask } from './jobs'
import { defaultRedactionOptions, type RedactionStyle } from './types'
import { exportDocument, prepareFile, scanDocument } from './file-adapters'
import { decodeText } from './file-adapters/encoding'
import { readOfficeZip, writeOfficeZip } from './file-adapters/archive'
import { xmlEscape } from './file-adapters/xml'
import { fixtureDocx, fixtureSpreadsheet } from './fixtures/builders'
import { validateOptions } from './validation'
import { preflightCompound } from './file-adapters/compound'

const options = defaultRedactionOptions()

test('prefixed credentials are fully covered beyond old regex caps and at token punctuation', () => {
  for (const value of [`sk-${'a'.repeat(256)}-fictionalSuffix`, `xoxb-${'a'.repeat(200)}-fictionalSuffix`, `sk-${'a'.repeat(30)}-`]) {
    const text = `credential ${value} end`
    const matches = detectSensitiveData(text, options)
    assert.equal(matches.length, 1)
    assert.equal(text.slice(matches[0]!.start, matches[0]!.end), value)
    const output = applyRedactions(text, matches, options)
    assert.equal(output, 'credential [REDACTED] end')
    validateRedactedText(text, output, matches, options)
  }
})

test('Authorization values equal to header words retain the correct original offsets', () => {
  const text = 'Authorization: Authorization'
  const matches = detectSensitiveData(text, options)
  assert.equal(text.slice(matches[0]!.start, matches[0]!.end), 'Authorization')
  assert.equal(matches[0]!.start, text.indexOf(':') + 2)
  assert.equal(applyRedactions(text, matches, options), 'Authorization: [REDACTED]')
})

test('JWT scanning remains bounded for repeated adversarial prefixes and large valid segments', () => {
  const started = performance.now()
  assert.deepEqual(detectSensitiveData('eyJ-'.repeat(200_000), options), [])
  assert.ok(performance.now() - started < 3000)
  const jwt = `eyJ${'a'.repeat(2100)}.${'b'.repeat(2100)}.${'c'.repeat(2100)}-`
  const matches = detectSensitiveData(jwt, options)
  assert.equal(matches.length, 1)
  assert.equal(matches[0]!.end, jwt.length)
  assert.equal(applyRedactions(jwt, matches, options), '[REDACTED]')
  const sentence = `Credential ${jwt}.`
  assert.equal(applyRedactions(sentence, detectSensitiveData(sentence, options), options), 'Credential [REDACTED].')
})

test('email detection covers the complete valid domain without retaining continuation labels', () => {
  const email = `reader@${'aa.'.repeat(11)}example.com`
  const input = `Contact ${email}.`
  const matches = detectSensitiveData(input, options)
  assert.equal(matches.length, 1)
  assert.equal(input.slice(matches[0]!.start, matches[0]!.end), email)
  assert.equal(applyRedactions(input, matches, options), 'Contact [REDACTED].')
})

test('XML-invalid replacement characters and unpaired surrogates fail before export', () => {
  for (const value of ['\ufffe', '\uffff', '\ud800', '\udc00']) {
    assert.throws(() => validateOptions({ ...options, style: 'custom', replacement: value }))
    assert.throws(() => xmlEscape(value))
  }
  assert.equal(xmlEscape('中文😀 &'), '中文😀 &amp;')
})

test('JSON verification checks paths and scalar types, not only value text', async () => {
  const doc = await prepareFile(new File(['{"original":"safe","number":42}'], 'structural.json'))
  const updates = new Map(doc.segments.map(segment => [segment.id, { text: segment.text, matches: [], options }]))
  await assert.rejects(() => doc.verify(new TextEncoder().encode('{"changed":"safe","number":42}'), updates), /validationFailed/)
  await assert.rejects(() => doc.verify(new TextEncoder().encode('{"original":"safe","number":"42"}'), updates), /validationFailed/)
})

test('review metadata is bounded independently of tiny JSON scalar values', async () => {
  await assert.rejects(() => prepareFile(new File([JSON.stringify({ ['x'.repeat(5000)]: 'fictional@example.com' })], 'long-path.json')), /tooLarge/)
  const text = JSON.stringify({ ['x'.repeat(3000)]: Array.from({ length: 1000 }, () => 'safe') })
  await assert.rejects(() => prepareFile(new File([text], 'repeated-path.json')), /tooLarge/)
})

test('plain adapters and text jobs share matches, Keep decisions and exact Unicode output', async () => {
  const input = '你好😀\r\nfictional@example.com repeated fictional@example.com\n+44 (20) 7946 0958\n10.1.2.3\n4111-1111-1111-1111\npassword: "fictional-secret"\n'
  for (const format of ['txt', 'md', 'log']) for (const style of ['replace', 'partial', 'custom'] as RedactionStyle[]) {
    const selected = { ...options, detectionTypes: options.detectionTypes.filter(type => type !== 'ip'), style, replacement: '<private>' }
    const doc = await prepareFile(new File([input], `parity.${format}`)), scan = scanDocument(doc, selected)
    const decisions = { [scan.matches[0]!.id]: 'keep' as const }
    const text = processTextTask({ kind: 'text', text: input, options: selected, decisions })
    assert.deepEqual(scan.matches, detectSensitiveData(input, selected))
    const output = await exportDocument(doc, scan.matches, decisions, selected, true)
    assert.equal(decodeText(output.bytes).text, text.output)
    assert.equal(output.keptCount, 1)
    assert.ok(text.output.includes('10.1.2.3'))
  }
})

test('all nine genuine formats preserve exactly the explicit Keep decision on reopen/rescan', async () => {
  for (const format of ['txt', 'md', 'log', 'json', 'csv', 'doc', 'docx', 'xls', 'xlsx']) {
    const bytes = new Uint8Array(await readFile(new URL(`./fixtures/sample.${format}`, import.meta.url)))
    const doc = await prepareFile(new File([bytes], `sample.${format}`)), scan = scanDocument(doc, options)
    assert.ok(scan.matches.length > 1, format)
    const kept = scan.matches[0]!, source = doc.segments.find(segment => segment.id === kept.sourceId)!
    const keptValue = source.text.slice(kept.start, kept.end)
    const output = await exportDocument(doc, scan.matches, { [kept.id]: 'keep' }, options, true)
    assert.equal(output.keptCount, 1)
    const reopened = await prepareFile(new File([output.bytes as Uint8Array<ArrayBuffer>], `sample.redacted.${output.outputFormat}`))
    const remaining = scanDocument(reopened, options).matches
    assert.equal(remaining.length, 1, format)
    const actual = reopened.segments.find(segment => segment.id === remaining[0]!.sourceId)!
    assert.equal(actual.text.slice(remaining[0]!.start, remaining[0]!.end), keptValue, format)
  }
})

test('DOCX safe reconstruction excludes deleted history, comments, macros and arbitrary original parts', async () => {
  const parts = Object.fromEntries([...readOfficeZip(fixtureDocx())].map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]))
  parts['word/document.xml'] = parts['word/document.xml']!.replace('</w:body>', '<w:del><w:p><w:r><w:t>deleted-private@example.com</w:t></w:r></w:p></w:del><w:ins><w:p><w:r><w:t>inserted-private@example.com</w:t></w:r></w:p></w:ins></w:body>')
  parts['word/vbaProject.bin'] = 'fictional-macro-private'
  parts['customXml/item1.xml'] = '<private>fictional-custom-private</private>'
  parts['word/embeddings/object1.bin'] = 'fictional-object-private'
  const doc = await prepareFile(new File([writeOfficeZip(parts) as Uint8Array<ArrayBuffer>], 'history.docx'))
  const scan = scanDocument(doc, options)
  const result = await exportDocument(doc, scan.matches, {}, options, true)
  const fresh = readOfficeZip(result.bytes)
  assert.equal(fresh.size, 3)
  const all = [...fresh.values()].map(bytes => new TextDecoder().decode(bytes)).join('')
  for (const secret of ['deleted-private', 'inserted-private', 'fictional-macro-private', 'fictional-custom-private', 'fictional-object-private']) assert.ok(!all.includes(secret), secret)
})

test('XLS and XLSX include very-hidden sheets and discard all original auxiliary carriers', async () => {
  for (const format of ['xls', 'xlsx'] as const) {
    const book = XLSX.read(fixtureSpreadsheet(format), { type: 'array' })
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['veryhidden-private@example.com']]), 'VeryHidden')
    book.Workbook!.Sheets!.push({ name: 'VeryHidden', Hidden: 2 })
    const bytes = new Uint8Array(XLSX.write(book, { type: 'array', bookType: format === 'xls' ? 'biff8' : 'xlsx', bookSST: true, compression: false }))
    const doc = await prepareFile(new File([bytes], `very-hidden.${format}`)), scan = scanDocument(doc, options)
    assert.ok(scan.matches.some(match => match.location?.sheet === 'VeryHidden'))
    const result = await exportDocument(doc, scan.matches, {}, options, true)
    const reopened = XLSX.read(result.bytes, { type: 'array', cellFormula: true })
    assert.equal(reopened.Sheets.VeryHidden!.A1!.v, '[REDACTED]')
    assert.equal(reopened.Workbook!.Sheets![2]!.Hidden, 2)
    assert.equal(reopened.Workbook?.Names?.length ?? 0, 0)
    assert.ok(!reopened.vbaraw)
    const actual = await prepareFile(new File([result.bytes as Uint8Array<ArrayBuffer>], `safe.${format}`))
    assert.equal(scanDocument(actual, options).matches.length, 0)
  }
})

test('spreadsheet validation rejects unreviewed OOXML parts and OLE streams', async () => {
  for (const format of ['xls', 'xlsx'] as const) {
    const doc = await prepareFile(new File([fixtureSpreadsheet(format) as Uint8Array<ArrayBuffer>], `parts.${format}`))
    const matches = scanDocument(doc, options).matches
    const updates = new Map(doc.segments.map(segment => [segment.id, { text: applyRedactions(segment.text, matches.filter(match => match.sourceId === segment.id), options), matches: matches.filter(match => match.sourceId === segment.id), options }]))
    const output = await doc.write(updates)
    let changed: Uint8Array
    if (format === 'xlsx') {
      const parts = Object.fromEntries([...readOfficeZip(output)].map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]))
      parts['xl/privatePayload.xml'] = '<private>fictional-hidden-private</private>'
      changed = writeOfficeZip(parts)
    }
    else {
      const CFB = await import('cfb/cfb.js')
      const container = CFB.read(output, { type: 'array' })
      CFB.utils.cfb_add(container, 'PrivatePayload', new TextEncoder().encode('fictional-hidden-private'))
      changed = new Uint8Array(CFB.write(container, { type: 'array' }) as ArrayBuffer)
    }
    await assert.rejects(() => doc.verify(changed, updates), /validationFailed/, format)
  }
})

test('legacy Office preflight bounds malicious FAT links, directory cycles and stream sizes before parsing', async () => {
  for (const format of ['doc', 'xls']) {
    const bytes = new Uint8Array(await readFile(new URL(`./fixtures/sample.${format}`, import.meta.url)))
    preflightCompound(bytes)
    const view = new DataView(bytes.buffer), sectorSize = 2 ** view.getUint16(30, true)
    const fatOffset = (view.getUint32(76, true) + 1) * sectorSize
    const directory = view.getUint32(48, true), directoryOffset = (directory + 1) * sectorSize
    const badFat = bytes.slice()
    new DataView(badFat.buffer).setUint32(fatOffset + directory * 4, directory, true)
    assert.throws(() => preflightCompound(badFat), /unsafeOffice/)
    const badDirectory = bytes.slice()
    new DataView(badDirectory.buffer).setUint32(directoryOffset + 76, 0, true)
    assert.throws(() => preflightCompound(badDirectory), /unsafeOffice/)
    const oversized = bytes.slice()
    new DataView(oversized.buffer).setUint32(directoryOffset + 120, 0x7fffffff, true)
    assert.throws(() => preflightCompound(oversized), /unsafeOffice/)
    const corrupt = bytes.slice()
    new DataView(corrupt.buffer).setUint32(76, 0x10000000, true)
    await assert.rejects(() => prepareFile(new File([corrupt], `unsafe.${format}`)), /unsafeOffice/)
  }
})
