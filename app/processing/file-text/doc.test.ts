import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as CFB from 'cfb/cfb.js'
import {
  cleanWordText,
  extractLegacyDocText,
  findDeletedRanges,
  mapFileRangesToText,
  parsePieceTable,
  readPieces,
  removeTextRanges,
} from './doc'
import { DOC_PASSWORD_MESSAGE, DOC_UNREADABLE_MESSAGE } from './messages'

const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url))

function writeUInt16LE(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = value & 0xff
  bytes[offset + 1] = (value >>> 8) & 0xff
}

function writeUInt32LE(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = value & 0xff
  bytes[offset + 1] = (value >>> 8) & 0xff
  bytes[offset + 2] = (value >>> 16) & 0xff
  bytes[offset + 3] = (value >>> 24) & 0xff
}

/**
 * A minimal but structurally faithful Word 97 `.doc`.
 *
 * The body is split into two pieces — one UTF-16LE and one compressed
 * Windows-1252 — because that split is the part of the format most likely to
 * break. `CFB.write` produces a real OLE2 container, so `extractLegacyDocText`
 * goes through exactly the same path as it does for a Word-authored file.
 */
function buildDoc({ encrypted = false, body = 'First part. Second part.' } = {}) {
  const split = 12
  const first = body.slice(0, split)
  const second = body.slice(split)
  const textOffset = 0x400
  const wordDocument = new Uint8Array(textOffset + body.length * 2 + 64)
  writeUInt16LE(wordDocument, 0, 0xa5ec)
  writeUInt16LE(wordDocument, 0x0a, encrypted ? 0x0100 : 0)
  writeUInt32LE(wordDocument, 0x4c, body.length)
  for (let index = 0; index < first.length; index += 1) writeUInt16LE(wordDocument, textOffset + index * 2, first.charCodeAt(index))
  const latinOffset = textOffset + first.length * 2
  for (let index = 0; index < second.length; index += 1) wordDocument[latinOffset + index] = second.charCodeAt(index)

  const fcClx = 0x100
  const table = new Uint8Array(0x400)
  table[fcClx] = 0x02
  writeUInt32LE(table, fcClx + 1, 4 * 3 + 8 * 2)
  writeUInt32LE(table, fcClx + 5, 0)
  writeUInt32LE(table, fcClx + 9, first.length)
  writeUInt32LE(table, fcClx + 13, body.length)
  writeUInt32LE(table, fcClx + 19, textOffset)
  writeUInt32LE(table, fcClx + 27, 0x40000000 | (latinOffset * 2))
  writeUInt32LE(wordDocument, 0x1a2, fcClx)
  writeUInt32LE(wordDocument, 0x1a6, 28)

  const container = CFB.utils.cfb_new()
  CFB.utils.cfb_add(container, 'WordDocument', wordDocument)
  CFB.utils.cfb_add(container, '0Table', table)
  return new Uint8Array(CFB.write(container, { type: 'buffer' }) as ArrayBuffer)
}

function streams(bytes: Uint8Array) {
  const container = CFB.read(bytes, { type: 'array' })
  const read = (name: string) => new Uint8Array(CFB.find(container, name)!.content)
  return { wordDocument: read('WordDocument'), table: read('0Table') }
}

test('walks the piece table and decodes UTF-16LE and Windows-1252 pieces', () => {
  const { wordDocument, table } = streams(buildDoc())
  const pieces = parsePieceTable(wordDocument, table)
  assert.equal(pieces.length, 2)
  assert.deepEqual(pieces[0], { start: 0, end: 12, offset: 0x400, bytesPerChar: 2 })
  assert.equal(pieces[1]!.start, 12)
  assert.equal(pieces[1]!.end, 24)
  assert.equal(pieces[1]!.bytesPerChar, 1)
  // A compressed descriptor stores half the byte offset in the low bits.
  assert.equal(pieces[1]!.offset, 0x400 + 24)
})

test('rejects a missing or malformed piece table', () => {
  const { wordDocument, table } = streams(buildDoc())
  const noClx = wordDocument.slice()
  writeUInt32LE(noClx, 0x1a2, 0)
  assert.throws(() => parsePieceTable(noClx, table), { code: 'invalid-input', message: DOC_UNREADABLE_MESSAGE })

  const wrongMarker = table.slice()
  wrongMarker[0x100] = 0x03
  assert.throws(() => parsePieceTable(wordDocument, wrongMarker), { code: 'invalid-input', message: DOC_UNREADABLE_MESSAGE })

  const badSize = table.slice()
  writeUInt32LE(badSize, 0x101, 5)
  assert.throws(() => parsePieceTable(wordDocument, badSize), { code: 'invalid-input', message: DOC_UNREADABLE_MESSAGE })

  assert.throws(() => parsePieceTable(wordDocument, new Uint8Array(4)), { code: 'invalid-input' })
})

test('concatenates pieces in document order and records where each landed', () => {
  const { wordDocument, table } = streams(buildDoc())
  const assembled = readPieces(wordDocument, parsePieceTable(wordDocument, table))
  assert.equal(assembled.text, 'First part. Second part.')
  assert.deepEqual(assembled.pieces.map(piece => [piece.textStart, piece.textEnd]), [[0, 12], [12, 24]])
})

test('removes text ranges without disturbing the rest', () => {
  assert.equal(removeTextRanges('abcdefghij', []), 'abcdefghij')
  // Indices 2..3 are "cd", so what remains is "ab" + "efghij".
  assert.equal(removeTextRanges('abcdefghij', [[2, 4]]), 'abefghij')
  // "cd" and "gh" go, leaving "ab" + "ef" + "ij".
  assert.equal(removeTextRanges('abcdefghij', [[2, 4], [6, 8]]), 'abefij')
  // Overlapping and out-of-order ranges must not drop the wrong characters.
  assert.equal(removeTextRanges('abcdefghij', [[6, 8], [2, 5]]), 'abfij')
  assert.equal(removeTextRanges('abcdefghij', [[0, 3], [3, 6]]), 'ghij')
  assert.equal(removeTextRanges('abc', [[0, 99]]), '')
})

test('maps file byte ranges onto text indices for both piece widths', () => {
  const decoded = [
    { textStart: 0, textEnd: 12, offset: 0x400, bytesPerChar: 2 as const },
    { textStart: 12, textEnd: 24, offset: 0x418, bytesPerChar: 1 as const },
  ]
  // Two UTF-16 characters at the start of the first piece.
  assert.deepEqual(mapFileRangesToText([[0x400, 0x404]], decoded), [[0, 2]])
  // Three compressed characters inside the second piece.
  assert.deepEqual(mapFileRangesToText([[0x41a, 0x41d]], decoded), [[14, 17]])
  // A range spanning both pieces is split, not merged.
  assert.deepEqual(mapFileRangesToText([[0x416, 0x41a]], decoded), [[11, 12], [12, 14]])
  assert.deepEqual(mapFileRangesToText([[0x500, 0x510]], decoded), [])
  assert.deepEqual(mapFileRangesToText([[5, 5]], decoded), [])
})

test('a document with no character-property table reports no deletions', () => {
  const { wordDocument, table } = streams(buildDoc())
  assert.deepEqual(findDeletedRanges(wordDocument, table), [])
})

test('cleans Word control characters and field codes', () => {
  assert.equal(cleanWordText('plain'), 'plain')
  assert.equal(cleanWordText('a\u0007b'), 'a\nb')
  assert.equal(cleanWordText('a\u000bb\u000cc\u000dd'), 'a\nb\nc\nd')
  assert.equal(cleanWordText('a\u0002b\u0005c\u0008d\u001fe'), 'abcde')
  // 0x1E is a non-breaking hyphen, not a line break.
  assert.equal(cleanWordText('well\u001eknown'), 'well\u2011known')
  // Field codes keep the result and drop the instruction.
  assert.equal(cleanWordText('Total: \u0013PAGE\u00141\u0015'), 'Total: 1')
  assert.equal(cleanWordText('Total: \u0013PAGE\u0015'), 'Total: ')
})

test('extracts a real Word 97-2003 file, ignoring tracked deletions', async () => {
  const text = await extractLegacyDocText(new Uint8Array(await fixture('sample.doc')))
  // The file contains an inserted sentence and a deleted one; the deleted text
  // must not be counted, and the Unicode characters must survive.
  assert.match(text, /A second test of reviewing/)
  assert.match(text, /This is a test of reviewing/)
  assert.match(text, /This text has been inserted/)
  assert.match(text, /😀/)
  assert.match(text, /∀/)
  // eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
  assert.doesNotMatch(text, /\u0000|\u0002|\u0013|\u0014|\u0015|\u001f/)
  assert.equal(text.length, 188)
})

test('extracts its own synthetic document end to end', async () => {
  assert.equal(await extractLegacyDocText(buildDoc()), 'First part. Second part.')
})

test('reports an unreadable file rather than an empty document', async () => {
  await assert.rejects(extractLegacyDocText(new Uint8Array(0)), { code: 'invalid-input', message: DOC_UNREADABLE_MESSAGE })
  await assert.rejects(extractLegacyDocText(new Uint8Array([1, 2, 3, 4])), { code: 'invalid-input', message: DOC_UNREADABLE_MESSAGE })
  // A file that claims to be OLE2 but is not a Word document.
  const bogus = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...new Array(504).fill(0)])
  await assert.rejects(extractLegacyDocText(bogus), { code: 'invalid-input', message: DOC_UNREADABLE_MESSAGE })
  // A ZIP container is a `.docx`, never a legacy `.doc`.
  await assert.rejects(extractLegacyDocText(new Uint8Array([0x50, 0x4b, 0x03, 0x04])), { code: 'invalid-input', message: DOC_UNREADABLE_MESSAGE })
})

test('a password-protected document is reported as unsupported', async () => {
  await assert.rejects(extractLegacyDocText(buildDoc({ encrypted: true })), {
    code: 'unsupported-format',
    message: DOC_PASSWORD_MESSAGE,
  })
})

test('decodes a large UTF-16 piece without overflowing the argument stack', () => {
  const text = '中文😀'.repeat(50_000)
  const bytes = new Uint8Array(Buffer.from(text, 'utf16le'))
  const result = readPieces(bytes, [{ start: 0, end: text.length, offset: 0, bytesPerChar: 2 }])
  assert.equal(result.text, text)
  assert.equal(result.pieces[0]?.textEnd, text.length)
})
