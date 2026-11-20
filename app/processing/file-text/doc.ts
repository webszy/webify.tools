import { ProcessingError } from '../errors'
import { DOC_PASSWORD_MESSAGE, DOC_UNREADABLE_MESSAGE } from './messages'

/**
 * Legacy Microsoft Word 97–2003 (`.doc`) text extraction.
 *
 * A `.doc` file is an OLE2 compound document. The text lives in the
 * `WordDocument` stream, and the byte ranges that make up the visible text are
 * described by the piece table in the `0Table`/`1Table` stream. This module
 * reads the container with `cfb` and implements the piece-table walk, then
 * decodes each piece as UTF-16LE or Windows-1252.
 *
 * Counting is not done here. The caller passes the result to `analyzeText()`.
 */

/** OLE2 compound file signature: `D0 CF 11 E0 A1 B1 1A E1`. */
const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
/** Word 97 FIB `wIdent`. */
const WORD_MAGIC = 0xa5ec

const OFF_FLAGS = 0x0a
const OFF_CCP_TEXT = 0x4c
const OFF_FC_PLCF_BTE_CHPX = 0x00fa
const OFF_LCB_PLCF_BTE_CHPX = 0x00fe
const OFF_FC_CLX = 0x01a2
const OFF_LCB_CLX = 0x01a6

/** `fEncrypted`: the document is protected and cannot be read. */
const FLAG_ENCRYPTED = 0x0100
/** `fWhichTblStm`: selects `1Table` instead of `0Table`. */
const FLAG_WHICH_TABLE = 0x0200

/** Set in a piece descriptor `fc` when the piece is 8-bit Windows-1252. */
const PIECE_COMPRESSED = 0x40000000

/** `sprmCFRMarkDel`: a character run belonging to a tracked deletion. */
const SPRM_FR_MARK_DEL = 0x0800

/** Property modifier operand sizes, indexed by `spra`. */
const SPRM_OPERAND_SIZE = [1, 1, 2, 4, 2, 2, -1, 3] as const

/** A character-property format block is one 512-byte sector. */
const FKP_SIZE = 512

/** Undefined slots in Windows-1252 are dropped rather than rendered as noise. */
const CP1252_HIGH = [
  '\u20AC', '', '\u201A', '\u0192', '\u201E', '\u2026', '\u2020', '\u2021',
  '\u02C6', '\u2030', '\u0160', '\u2039', '\u0152', '', '\u017D', '',
  '', '\u2018', '\u2019', '\u201C', '\u201D', '\u2022', '\u2013', '\u2014',
  '\u02DC', '\u2122', '\u0161', '\u203A', '\u0153', '', '\u017E', '\u0178',
]

function readUInt16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8)
}

function readUInt32LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0
}

function decodeUtf16Le(bytes: Uint8Array): string {
  return new TextDecoder('utf-16le', { ignoreBOM: true }).decode(bytes)
}

function decodeCp1252(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) {
    if (byte < 0x80 || byte >= 0xa0) out += String.fromCharCode(byte)
    else out += CP1252_HIGH[byte - 0x80] ?? ''
  }
  return out
}

export interface DocPiece {
  /** Character position where this piece starts, in the document's own order. */
  start: number
  /** Character position where this piece ends. */
  end: number
  /** Offset of the piece's bytes inside the `WordDocument` stream. */
  offset: number
  /** Bytes per character: 2 for UTF-16LE pieces, 1 for Windows-1252 pieces. */
  bytesPerChar: 1 | 2
}

/**
 * Walk the `Clx` structure at `fcClx` and return the piece table.
 * Throws when the file has no usable piece table.
 */
export function parsePieceTable(wordDocument: Uint8Array, table: Uint8Array, maxPieces?: number): DocPiece[] {
  const fcClx = readUInt32LE(wordDocument, OFF_FC_CLX)
  const lcbClx = readUInt32LE(wordDocument, OFF_LCB_CLX)
  if (lcbClx < 5 || fcClx + lcbClx > table.length) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)

  // `Clx` = zero or more `Prc` blocks (0x01 + 2-byte size) followed by a `Pcdt`.
  let pos = fcClx
  while (table[pos] === 0x01) {
    if (pos + 3 > fcClx + lcbClx) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
    pos += 3 + readUInt16LE(table, pos + 1)
  }
  if (table[pos] !== 0x02 || pos + 5 > fcClx + lcbClx) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
  const pieceTableSize = readUInt32LE(table, pos + 1)
  pos += 5
  if (pieceTableSize < 4 || (pieceTableSize - 4) % 12 !== 0) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)

  const pieceCount = (pieceTableSize - 4) / 12
  const descriptorBase = pos + (pieceCount + 1) * 4
  const boundary = maxPieces === undefined ? table.length : fcClx + lcbClx
  if (descriptorBase + pieceCount * 8 > boundary) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
  if (maxPieces !== undefined && pieceCount > maxPieces) throw new ProcessingError('invalid-input', 'tooLarge')

  const pieces: DocPiece[] = []
  for (let index = 0; index < pieceCount; index += 1) {
    const start = readUInt32LE(table, pos + index * 4)
    const end = readUInt32LE(table, pos + (index + 1) * 4)
    if (end < start) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
    const raw = readUInt32LE(table, descriptorBase + index * 8 + 2)
    const compressed = (raw & PIECE_COMPRESSED) !== 0
    pieces.push({
      start,
      end,
      offset: compressed ? (raw & ~PIECE_COMPRESSED) >>> 1 : raw,
      bytesPerChar: compressed ? 1 : 2,
    })
  }
  return pieces
}

/** One decoded piece together with the text range it occupies. */
export interface DecodedPiece {
  /** Index of this piece's first character in the concatenated text. */
  textStart: number
  /** Index one past this piece's last character in the concatenated text. */
  textEnd: number
  /** Byte offset of the piece inside the `WordDocument` stream. */
  offset: number
  bytesPerChar: 1 | 2
}

export interface AssembledText {
  text: string
  pieces: DecodedPiece[]
}

/** Concatenate every piece in document order, recording where each one landed. */
export function readPieces(wordDocument: Uint8Array, pieces: readonly DocPiece[]): AssembledText {
  let text = ''
  const decoded: DecodedPiece[] = []
  for (const piece of pieces) {
    const byteLength = (piece.end - piece.start) * piece.bytesPerChar
    if (!byteLength) continue
    const end = Math.min(piece.offset + byteLength, wordDocument.length)
    if (piece.offset >= end) continue
    const slice = wordDocument.subarray(piece.offset, end)
    const value = piece.bytesPerChar === 2 ? decodeUtf16Le(slice) : decodeCp1252(slice)
    decoded.push({ textStart: text.length, textEnd: text.length + value.length, offset: piece.offset, bytesPerChar: piece.bytesPerChar })
    text += value
  }
  return { text, pieces: decoded }
}

/**
 * File positions of every character run that belongs to a tracked deletion.
 *
 * Word records this in the character-property run table: each run points at a
 * 512-byte format block whose property list may contain `sprmCFRMarkDel`. Those
 * characters are not part of the document a reader sees, so they must not be
 * counted. The file positions are byte offsets into the `WordDocument` stream.
 */
export function findDeletedRanges(wordDocument: Uint8Array, table: Uint8Array, limit = Infinity): Array<[number, number]> {
  const fc = readUInt32LE(wordDocument, OFF_FC_PLCF_BTE_CHPX)
  const lcb = readUInt32LE(wordDocument, OFF_LCB_PLCF_BTE_CHPX)
  if (!fc || lcb < 8 || fc + lcb > table.length) return []

  const runCount = Math.floor((lcb - 4) / 8)
  const pageNumbers = fc + (runCount + 1) * 4
  const ranges: Array<[number, number]> = []
  const visited = new Set<number>()

  for (let index = 0; index < runCount; index += 1) {
    const blockStart = readUInt32LE(table, pageNumbers + index * 4) * FKP_SIZE
    if (blockStart + FKP_SIZE > wordDocument.length || visited.has(blockStart)) continue
    visited.add(blockStart)
    const block = wordDocument.subarray(blockStart, blockStart + FKP_SIZE)
    const crun = block[FKP_SIZE - 1]!
    if (!crun || (crun + 1) * 4 + crun > FKP_SIZE) continue

    for (let run = 0; run < crun; run += 1) {
      const rgb = block[(crun + 1) * 4 + run]!
      if (!rgb) continue
      const chpxOffset = rgb * 2
      if (chpxOffset >= FKP_SIZE) continue
      const cb = block[chpxOffset]!
      if (!cb || chpxOffset + 1 + cb > FKP_SIZE) continue
      if (hasDeletedFlag(block.subarray(chpxOffset + 1, chpxOffset + 1 + cb))) {
        if (ranges.length >= limit) throw new ProcessingError('invalid-input', 'tooLarge')
        ranges.push([readUInt32LE(block, run * 4), readUInt32LE(block, run * 4 + 4)])
      }
    }
  }
  return ranges
}

/** Walk a property list and report whether `sprmCFRMarkDel` is switched on. */
function hasDeletedFlag(grpprl: Uint8Array): boolean {
  let offset = 0
  while (offset + 1 < grpprl.length) {
    const sprm = readUInt16LE(grpprl, offset)
    offset += 2
    if (sprm === SPRM_FR_MARK_DEL) return (grpprl[offset]! & 0x01) === 0x01
    const spra = (sprm >> 13) & 0x07
    const size = SPRM_OPERAND_SIZE[spra]!
    offset += size === -1 ? grpprl[offset]! + 1 : size
  }
  return false
}

/** Remove the character ranges that a tracked deletion covers. */
export function removeTextRanges(text: string, ranges: ReadonlyArray<readonly [number, number]>): string {
  if (!ranges.length) return text
  const sorted = [...ranges].sort((left, right) => left[0] - right[0])
  let out = ''
  let cursor = 0
  for (const [start, end] of sorted) {
    const from = Math.max(cursor, start)
    const to = Math.max(from, end)
    if (from > cursor) out += text.slice(cursor, from)
    cursor = to
  }
  return cursor < text.length ? out + text.slice(cursor) : out
}

/** Translate byte ranges inside the `WordDocument` stream into text indices. */
export function mapFileRangesToText(
  ranges: ReadonlyArray<readonly [number, number]>,
  decoded: readonly DecodedPiece[],
): Array<[number, number]> {
  const mapped: Array<[number, number]> = []
  for (const [start, end] of ranges) {
    if (end <= start) continue
    for (const piece of decoded) {
      const pieceEnd = piece.offset + (piece.textEnd - piece.textStart) * piece.bytesPerChar
      const overlapStart = Math.max(start, piece.offset)
      const overlapEnd = Math.min(end, pieceEnd)
      if (overlapStart >= overlapEnd) continue
      mapped.push([
        piece.textStart + (overlapStart - piece.offset) / piece.bytesPerChar,
        piece.textStart + (overlapEnd - piece.offset) / piece.bytesPerChar,
      ])
    }
  }
  return mapped
}

/**
 * Word stores field codes, footnote separators and other markers inline with the
 * body text. Map the ones that carry meaning and drop the rest so the counted
 * text matches what a reader sees.
 */
export function cleanWordText(text: string): string {
  // eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
  let cleaned = text.replace(/[\u0002\u0005\u0008\u001f]/g, '')
    // 0x07 ends a table cell, so it reads as a line break rather than a tab.
    // eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
    .replace(/[\u0007\u000a\u000b\u000c\u000d]/g, '\n')
    // eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
    .replace(/\u001e/g, '\u2011')
  // Field result text is wrapped in 0x13 (begin) / 0x14 (separator) / 0x15 (end).
  let replaced = true
  while (replaced) {
    replaced = false
    // eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
    cleaned = cleaned.replace(/\u0013[^\u0013\u0014\u0015]*\u0014?([^\u0013\u0014\u0015]*)\u0015/g, (_match, result: string) => {
      replaced = true
      return result
    })
  }
  // eslint-disable-next-line no-control-regex -- Word/document controls are intentionally matched as data.
  return cleaned.replace(/[\u0000-\u0008\u0013-\u0015\u001f]/g, '')
}

function hasOleSignature(bytes: Uint8Array): boolean {
  return OLE_SIGNATURE.every((byte, index) => bytes[index] === byte)
}

/**
 * Extract the main document text from a legacy `.doc` file.
 *
 * Only the body text is returned: footnotes, headers, footers, annotations and
 * text boxes are outside the body character range and are intentionally skipped.
 */
export async function readLegacyDocBody(bytes: Uint8Array, maxCharacters?: number) {
  if (!bytes.length) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
  if (!hasOleSignature(bytes)) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)

  // `cfb`'s CommonJS main has no file extension, which Node's ESM resolver
  // rejects, so the explicit subpath is imported (declared in `vendor.d.ts`).
  const CFB = await import('cfb/cfb.js')
  let container: ReturnType<typeof CFB.read>
  try {
    container = CFB.read(bytes, { type: 'array' })
  }
  catch (cause) {
    throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE, { cause })
  }

  const toBytes = (entry: { content?: unknown } | null | undefined): Uint8Array | null => {
    const content = entry?.content
    if (!content) return null
    return content instanceof Uint8Array ? content : new Uint8Array(content as ArrayBuffer)
  }

  const wordDocument = toBytes(CFB.find(container, 'WordDocument'))
  if (!wordDocument || wordDocument.length < 0x0200) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
  if (readUInt16LE(wordDocument, 0) !== WORD_MAGIC) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)

  const flags = readUInt16LE(wordDocument, OFF_FLAGS)
  if (flags & FLAG_ENCRYPTED) throw new ProcessingError('unsupported-format', DOC_PASSWORD_MESSAGE)

  const table = toBytes(CFB.find(container, flags & FLAG_WHICH_TABLE ? '1Table' : '0Table'))
  if (!table) throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)

  const pieces = parsePieceTable(wordDocument, table, maxCharacters === undefined ? undefined : 4096)
  if (maxCharacters !== undefined) {
    if ((pieces.at(-1)?.end ?? 0) > maxCharacters) {
      throw new ProcessingError('invalid-input', 'tooLarge')
    }
    if (pieces.some(piece => piece.offset + (piece.end - piece.start) * piece.bytesPerChar > wordDocument.length)) {
      throw new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)
    }
  }
  const { text, pieces: decoded } = readPieces(wordDocument, pieces)
  // `ccpText` is the body length; everything after it is a non-body story.
  const bodyLength = readUInt32LE(wordDocument, OFF_CCP_TEXT)
  const body = bodyLength && bodyLength < text.length ? text.slice(0, bodyLength) : text
  const deleted = findDeletedRanges(wordDocument, table, maxCharacters === undefined ? undefined : 50_000)
  if (maxCharacters !== undefined && deleted.length * decoded.length > 2_000_000) {
    throw new ProcessingError('invalid-input', 'tooLarge')
  }
  return { wordDocument, table, body, decoded, deleted: mapFileRangesToText(deleted, decoded) }
}

export async function extractLegacyDocText(bytes: Uint8Array): Promise<string> {
  const { body, deleted } = await readLegacyDocBody(bytes)
  return cleanWordText(removeTextRanges(body, deleted))
}
