import type { CellObject } from 'xlsx'
import { readSpreadsheetWorkbook } from '../redaction/file-adapters/spreadsheet'
import { cellAddress, parseCellAddress, validCell } from './cells'
import { ExtractorError, limits, type DocumentModel, type ExcelFormat, type Range, type WorkbookCell } from './types'

function cellValue(cell: CellObject | undefined): string | null {
  const value: unknown = cell?.v
  if (cell?.t === 'e') return null
  if (value instanceof Date && Number.isFinite(value.getTime())) return cell?.w && cell.z !== 'General' ? cell.w : value.toISOString()
  if (typeof value === 'string') return value.trim() ? value : null
  if (typeof value === 'number' && Number.isFinite(value) || typeof value === 'boolean') return String(value)
  return null
}

export async function readSpreadsheetModel(format: ExcelFormat, bytes: Uint8Array): Promise<DocumentModel> {
  const { workbook, missing, blanks } = await readSpreadsheetWorkbook(bytes, format, true)
  let characters = 0
  let mergeCount = 0
  const sheets = workbook.SheetNames.map((name) => {
    const sheet = Object.hasOwn(workbook.Sheets, name) ? workbook.Sheets[name] : undefined
    if (!sheet || !name || name.length > 31) throw new ExtractorError('invalidFile')
    const cells = new Map<string, WorkbookCell>()
    const unavailable = missing.get(name) ?? new Set<string>()
    const empty = blanks?.get(name)
    const addresses = new Set([...Object.keys(sheet).filter(key => !key.startsWith('!')), ...unavailable])
    const merges: Range[] = []
    for (const merge of sheet['!merges'] ?? []) {
      const start = { row: merge.s.r + 1, column: merge.s.c + 1 }
      const end = { row: merge.e.r + 1, column: merge.e.c + 1 }
      if (++mergeCount > 4096) throw new ExtractorError('tooLarge')
      if (!validCell(start, format) || !validCell(end, format) || end.row < start.row || end.column < start.column) {
        throw new ExtractorError('invalidFile')
      }
      if (merges.some(other => start.row <= other.end.row && end.row >= other.start.row && start.column <= other.end.column && end.column >= other.start.column)) {
        throw new ExtractorError('invalidFile')
      }
      merges.push({ start, end })
    }
    for (const address of addresses) {
      if (empty?.has(address)) continue
      const position = parseCellAddress(address, format)
      if (!position || address !== cellAddress(position)) throw new ExtractorError('invalidFile')
      const cell = sheet[address] as CellObject | undefined
      const issue = unavailable.has(address) ? 'formulaUnavailable' : cell?.t === 'e' ? 'cellError' : undefined
      const value = issue ? null : cellValue(cell)
      if (value === null && !issue) continue
      if (value !== null && (value.length > 32767 || (characters += value.length) > limits.characters)) {
        throw new ExtractorError('tooLarge')
      }
      cells.set(address, { ...position, address, value, issue })
    }
    return { name, cells, merges }
  })
  return { format, sheets }
}
