import { ProcessingError } from '../errors'
import { cleanWordText, readLegacyDocBody, removeTextRanges } from './doc'
import { DOC_UNREADABLE_MESSAGE } from './messages'
import type { WordBlock, WordCell } from './word-blocks'

interface ParagraphProperties {
  depth: number
  rowEnd: boolean
  cellEnd: boolean
  columns: number
}

const operandSizes = [1, 1, 2, 4, 2, 2, 0, 3]
const unreadable = () => new ProcessingError('invalid-input', DOC_UNREADABLE_MESSAGE)

function paragraphProperties(wordDocument: Uint8Array, tableStream: Uint8Array, limit: number) {
  const word = new DataView(wordDocument.buffer, wordDocument.byteOffset, wordDocument.byteLength)
  const table = new DataView(tableStream.buffer, tableStream.byteOffset, tableStream.byteLength)
  const start = word.getUint32(0x102, true)
  const size = word.getUint32(0x106, true)
  const properties = new Map<number, ParagraphProperties>()
  if (size === 0) return properties
  if (size < 4 || (size - 4) % 8 || start + size > table.byteLength) throw unreadable()
  const count = (size - 4) / 8
  const seen = new Set<number>()
  for (let index = 0; index < count; index++) {
    const page = table.getUint32(start + (count + 1 + index) * 4, true) * 512
    if (seen.has(page)) continue
    if (page + 512 > word.byteLength) throw unreadable()
    seen.add(page)
    const runs = word.getUint8(page + 511)
    const offsets = (runs + 1) * 4
    const dataStart = offsets + runs * 13
    if (dataStart > 511) throw unreadable()
    for (let run = 0; run < runs; run++) {
      let position = word.getUint8(page + offsets + run * 13) * 2
      if (!position) continue
      if (position < dataStart || position >= 510) throw unreadable()
      let length = word.getUint8(page + position++) * 2 - 1
      if (length < 0) length = word.getUint8(page + position++) * 2
      const end = position + length
      if (length < 2 || end > 511) throw unreadable()
      position += 2
      const result: ParagraphProperties = { depth: 0, rowEnd: false, cellEnd: false, columns: 0 }
      while (position + 2 <= end) {
        const sprm = word.getUint16(page + position, true)
        position += 2
        const operand = word.getUint8(page + position)
        if (sprm === 0x2416 && operand) result.depth ||= 1
        if (sprm === 0x2417 && operand) result.rowEnd = true
        if (sprm === 0x244b && operand) result.cellEnd = true
        if (sprm === 0x244c && operand) result.rowEnd = true
        if (sprm === 0x6649 && position + 4 <= end) result.depth = word.getUint32(page + position, true)
        if (sprm === 0xd608 || sprm === 0xd606) {
          if (position + 3 > end) break
          result.columns = word.getUint8(page + position + 2)
          position += word.getUint16(page + position, true) + 1
        }
        else {
          const width = operandSizes[sprm >>> 13]!
          position += width || operand + 1
        }
      }
      if (result.depth || result.rowEnd || result.cellEnd) {
        if (properties.size >= limit || result.depth > 32) throw new ProcessingError('invalid-input', 'tooLarge')
        properties.set(word.getUint32(page + (run + 1) * 4, true), result)
      }
    }
  }
  return properties
}

interface OpenTable {
  table: Extract<WordBlock, { kind: 'table' }>
  row: WordCell[]
  cell: WordBlock[]
}

export async function readLegacyWordBlocks(bytes: Uint8Array, maxCharacters: number, maxBlocks: number): Promise<WordBlock[]> {
  const { wordDocument, table, body, decoded, deleted } = await readLegacyDocBody(bytes, maxCharacters)
  const properties = paragraphProperties(wordDocument, table, maxBlocks)
  const blocks: WordBlock[] = []
  const tables: OpenTable[] = []
  const ranges = deleted.sort((left, right) => left[0] - right[0])
  let rangeIndex = 0
  let pieceIndex = 0
  let paragraphStart = 0
  let blockCount = 0

  function finishCell(current: OpenTable) {
    current.row.push({ column: current.row.length + 1, span: 1, blocks: current.cell })
    current.cell = []
  }

  function finishRow(current: OpenTable) {
    if (current.cell.length) finishCell(current)
    if (current.row.length) current.table.rows.push(current.row)
    current.row = []
  }

  function closeTables(depth: number) {
    while (tables.length > depth) finishRow(tables.pop()!)
  }

  function paragraph(start: number, end: number, marker: string, property?: ParagraphProperties) {
    if (++blockCount > maxBlocks) throw new ProcessingError('invalid-input', 'tooLarge')
    while (rangeIndex < ranges.length && ranges[rangeIndex]![1] <= start) rangeIndex++
    const localDeletes: Array<[number, number]> = []
    for (let index = rangeIndex; index < ranges.length && ranges[index]![0] < end; index++) {
      localDeletes.push([Math.max(0, ranges[index]![0] - start), Math.min(end, ranges[index]![1]) - start])
    }
    const text = cleanWordText(removeTextRanges(body.slice(start, end), localDeletes))
    const depth = property?.depth || (marker === '\u0007' ? 1 : 0)
    closeTables(depth)
    while (tables.length < depth) {
      const table: OpenTable['table'] = { kind: 'table', rows: [] }
      ;(tables.at(-1)?.cell ?? blocks).push(table)
      tables.push({ table, row: [], cell: [] })
    }
    const current = tables.at(-1)
    if (!current) {
      blocks.push({ kind: 'paragraph', text })
      return
    }
    if (property?.rowEnd) {
      if (text) current.cell.push({ kind: 'paragraph', text })
      if (property.columns > current.row.length && current.cell.length === 0) finishCell(current)
      finishRow(current)
      return
    }
    current.cell.push({ kind: 'paragraph', text })
    if (property?.cellEnd || marker === '\u0007') finishCell(current)
  }

  for (let index = 0; index < body.length; index++) {
    const marker = body[index]!
    if (marker !== '\r' && marker !== '\u0007') continue
    while (decoded[pieceIndex] && decoded[pieceIndex]!.textEnd <= index) pieceIndex++
    const piece = decoded[pieceIndex]
    const position = piece ? piece.offset + (index + 1 - piece.textStart) * piece.bytesPerChar : -1
    const property = properties.get(position)
    if (marker === '\u0007' && !property) throw unreadable()
    paragraph(paragraphStart, index, marker, property)
    paragraphStart = index + 1
  }
  if (paragraphStart < body.length) paragraph(paragraphStart, body.length, '')
  closeTables(0)
  return blocks
}
