import type { ExcelFormat, Point, Range, WorkbookSheet } from './types'

export function rowLimit(format: ExcelFormat): number {
  return format === 'xls' ? 65536 : 1048576
}

export function columnLimit(format: ExcelFormat): number {
  return format === 'xls' ? 256 : 16384
}

export function validCell(point: Point, format: ExcelFormat): boolean {
  return Number.isInteger(point.row) && point.row >= 1 && point.row <= rowLimit(format)
    && Number.isInteger(point.column) && point.column >= 1 && point.column <= columnLimit(format)
}

export function cellAddress({ row, column }: Point): string {
  let letters = ''
  for (let index = column; index > 0; index = Math.floor((index - 1) / 26)) {
    letters = String.fromCharCode(65 + (index - 1) % 26) + letters
  }
  return `${letters}${row}`
}

export function parseCellAddress(text: string, format: ExcelFormat): Point | null {
  const match = /^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(text)
  if (!match) return null
  let column = 0
  for (const letter of match[1]!.toUpperCase()) column = column * 26 + letter.charCodeAt(0) - 64
  const point = { row: Number(match[2]), column }
  return validCell(point, format) ? point : null
}

export function sameSheet(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase()
}

export function containingMerge(sheet: WorkbookSheet, point: Point): Range | undefined {
  return sheet.merges.find(({ start, end }) => point.row >= start.row && point.row <= end.row && point.column >= start.column && point.column <= end.column)
}
