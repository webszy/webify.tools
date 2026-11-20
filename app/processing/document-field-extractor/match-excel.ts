import { cellAddress, containingMerge, parseCellAddress, rowLimit, sameSheet, validCell } from './cells'
import type { Candidate, ExcelFormat, FieldConfig, FieldIssue, Point, WorkbookCell, WorkbookSheet } from './types'

export function excelCandidate(sheet: WorkbookSheet, point: Point): Candidate {
  const position = containingMerge(sheet, point)?.start ?? point
  const address = cellAddress(position)
  const cell = sheet.cells.get(address)
  return { value: cell?.value ?? null, source: { kind: 'excel', sheet: sheet.name, address, ...position }, issue: cell?.issue }
}

function referenceTarget(reference: string, sheets: WorkbookSheet[], format: ExcelFormat) {
  const separator = reference.lastIndexOf('!')
  const sheetName = separator >= 0 ? reference.slice(0, separator) : ''
  const quoted = /^'((?:[^']|'')*)'$/.exec(sheetName)
  const name = quoted ? quoted[1]!.replace(/''/g, '\'') : sheetName
  const sheet = separator >= 0 ? sheets.find(item => sameSheet(item.name, name)) : sheets.length === 1 ? sheets[0] : undefined
  const point = parseCellAddress(reference.slice(separator + 1), format)
  return sheet && point ? { sheet, point } : null
}

function* labelTargets(sheet: WorkbookSheet, cell: WorkbookCell, format: ExcelFormat, direction: FieldConfig['direction']): Generator<Candidate> {
  const merge = containingMerge(sheet, cell)
  if (merge && (merge.start.row !== cell.row || merge.start.column !== cell.column)) return
  const right = { row: cell.row, column: (merge?.end.column ?? cell.column) + 1 }
  const below = { row: (merge?.end.row ?? cell.row) + 1, column: cell.column }
  if (direction !== 'below' && validCell(right, format)) yield excelCandidate(sheet, right)
  if (direction !== 'right' && validCell(below, format)) yield excelCandidate(sheet, below)
}

function* headerTargets(sheet: WorkbookSheet, cell: WorkbookCell, targetRow: number): Generator<Candidate> {
  const merge = containingMerge(sheet, cell)
  if (merge && (cell.row !== merge.start.row || cell.column !== merge.start.column || targetRow <= merge.end.row)) return
  const endColumn = merge?.end.column ?? cell.column
  for (let column = cell.column; column <= endColumn; column++) {
    yield excelCandidate(sheet, { row: targetRow, column })
  }
}

export function excelMatches(
  format: ExcelFormat,
  sheets: WorkbookSheet[],
  config: FieldConfig,
  matchesLabel: (value: string) => boolean,
): { candidates?: Iterable<Candidate>, issue?: FieldIssue } {
  const scope = config.scope
  const scoped = scope.kind === 'sheet' ? sheets.filter(sheet => sameSheet(sheet.name, scope.sheet)) : sheets
  if (!scoped.length || scope.kind === 'page') return { issue: 'invalidScope' }
  if (config.mode === 'reference') {
    const target = referenceTarget(config.reference?.trim() ?? '', scoped, format)
    return target ? { candidates: [excelCandidate(target.sheet, target.point)] } : { issue: 'invalidReference' }
  }
  const headerRow = config.headerRow ?? 1
  const targetRow = config.targetRow ?? 0
  if (config.mode === 'header'
    && (!Number.isInteger(headerRow) || !Number.isInteger(targetRow) || headerRow < 1 || targetRow <= headerRow || targetRow > rowLimit(format))) {
    return { issue: 'invalidRows' }
  }
  function* candidates() {
    for (const sheet of scoped) {
      for (const cell of sheet.cells.values()) {
        if (config.mode === 'header' && cell.row !== headerRow) continue
        if (cell.value === null || cell.issue || !matchesLabel(cell.value)) continue
        if (config.mode === 'header') yield* headerTargets(sheet, cell, targetRow)
        else yield* labelTargets(sheet, cell, format, config.direction)
      }
    }
  }
  return { candidates: candidates() }
}
