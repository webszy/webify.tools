import * as CFB from 'cfb/cfb.js'
import { extractLegacyDocText, parsePieceTable } from '../app/processing/file-text/doc.ts'

function writeUInt16LE(bytes, offset, value) {
  bytes[offset] = value & 0xff
  bytes[offset + 1] = (value >>> 8) & 0xff
}
function writeUInt32LE(bytes, offset, value) {
  bytes[offset] = value & 0xff
  bytes[offset + 1] = (value >>> 8) & 0xff
  bytes[offset + 2] = (value >>> 16) & 0xff
  bytes[offset + 3] = (value >>> 24) & 0xff
}

/** Build a Word 97 .doc with two pieces: UTF-16LE then compressed CP1252. */
function buildDoc({ encrypted = false, cp1252 = false } = {}) {
  const latin = 'Second part.'
  const unicode = 'First part. '
  const body = unicode + latin
  const bodyChars = unicode.length + latin.length

  const textOffset = 0x400
  const wordDocument = new Uint8Array(textOffset + bodyChars * 2 + 64)
  writeUInt16LE(wordDocument, 0, 0xa5ec)
  writeUInt16LE(wordDocument, 0x0a, encrypted ? 0x0100 : 0)
  writeUInt32LE(wordDocument, 0x4c, bodyChars)
  writeUInt32LE(wordDocument, 0xfa, 0)
  writeUInt32LE(wordDocument, 0xfe, 0)

  // UTF-16LE piece for the first part.
  for (let i = 0; i < unicode.length; i += 1) writeUInt16LE(wordDocument, textOffset + i * 2, unicode.charCodeAt(i))
  // Compressed (CP1252) piece for the second part.
  const latinOffset = textOffset + unicode.length * 2
  for (let i = 0; i < latin.length; i += 1) wordDocument[latinOffset + i] = latin.charCodeAt(i)

  const fcClx = 0x100
  const table = new Uint8Array(0x400)
  table[fcClx] = 0x02
  writeUInt32LE(table, fcClx + 1, 4 * 3 + 8 * 2)
  writeUInt32LE(table, fcClx + 5, 0)
  writeUInt32LE(table, fcClx + 9, unicode.length)
  writeUInt32LE(table, fcClx + 13, bodyChars)
  writeUInt16LE(table, fcClx + 17, 0)
  writeUInt32LE(table, fcClx + 19, textOffset)
  writeUInt16LE(table, fcClx + 23, 0)
  writeUInt16LE(table, fcClx + 25, 0)
  writeUInt32LE(table, fcClx + 27, 0x40000000 | (latinOffset * 2))
  writeUInt16LE(table, fcClx + 31, 0)

  writeUInt32LE(wordDocument, 0x1a2, fcClx)
  writeUInt32LE(wordDocument, 0x1a6, 28)

  const container = CFB.utils.cfb_new()
  CFB.utils.cfb_add(container, 'WordDocument', wordDocument)
  CFB.utils.cfb_add(container, '0Table', table)
  return new Uint8Array(CFB.write(container, { type: 'buffer' }))
}

const bytes = buildDoc()
console.log('size', bytes.length)
const pieces = parsePieceTable(
  new Uint8Array(CFB.find(CFB.read(bytes, { type: 'array' }), 'WordDocument').content),
  new Uint8Array(CFB.find(CFB.read(bytes, { type: 'array' }), '0Table').content),
)
console.log('pieces', JSON.stringify(pieces))
console.log('text', JSON.stringify(await extractLegacyDocText(bytes)))

try {
  await extractLegacyDocText(buildDoc({ encrypted: true }))
  console.log('encrypted: NO ERROR (bad)')
}
catch (error) {
  console.log('encrypted:', error.code, error.message)
}
