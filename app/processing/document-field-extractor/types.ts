import type { WordBlock } from '../file-text/word-blocks'

export const extensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'md', 'markdown'] as const
export const documentAccept = extensions.map(extension => `.${extension}`).join(',')
export type DocumentExtension = typeof extensions[number]
export type DocumentFormat = Exclude<DocumentExtension, 'markdown'>
export type ExcelFormat = 'xls' | 'xlsx'

export const limits = {
  bytes: 10 * 1024 * 1024,
  pages: 300,
  blocks: 50_000,
  pdfRuns: 200_000,
  characters: 2_000_000,
  fields: 32,
  fieldCharacters: 160,
  aliasesCharacters: 600,
  candidates: 100,
  preview: 12,
  timeout: 30_000,
} as const

export interface Point { row: number, column: number }
export interface Range { start: Point, end: Point }
export type CellIssue = 'formulaUnavailable' | 'cellError'
export interface WorkbookCell extends Point {
  address: string
  value: string | null
  issue?: CellIssue
}
export interface WorkbookSheet {
  name: string
  cells: Map<string, WorkbookCell>
  merges: Range[]
}

export type DocumentModel =
  | { format: 'pdf', pages: Array<{ number: number, blocks: string[] }> }
  | { format: 'doc' | 'docx', blocks: WordBlock[] }
  | { format: ExcelFormat, sheets: WorkbookSheet[] }
  | { format: 'txt' | 'md', lines: string[] }

export type SourceLocation =
  | { kind: 'pdf', page: number, block: number }
  | { kind: 'paragraph', paragraph: number, line: number }
  | { kind: 'wordCell', table: number, row: number, column: number }
  | ({ kind: 'excel', sheet: string, address: string } & Point)
  | { kind: 'line', line: number }

export interface LocatedText { value: string, source: SourceLocation }
export interface DocumentInfo {
  format: DocumentFormat
  pageCount: number
  sheetNames: string[]
  preview: LocatedText[]
}

export type MatchMode = 'exact' | 'contains' | 'reference' | 'header'
export type MatchDirection = 'auto' | 'right' | 'below'
export type FieldScope = { kind: 'document' } | { kind: 'page', page: number } | { kind: 'sheet', sheet: string }
export interface FieldConfig {
  key: string
  label: string
  aliases: string[]
  mode: MatchMode
  scope: FieldScope
  direction?: MatchDirection
  reference?: string
  headerRow?: number
  targetRow?: number
}

export interface Candidate {
  value: string | null
  source: SourceLocation
  issue?: CellIssue
}
export type FieldIssue = CellIssue | 'invalidScope' | 'invalidReference' | 'invalidRows' | 'tooManyCandidates'
export interface FieldResult {
  key: string
  label: string
  status: 'matched' | 'missing' | 'ambiguous' | 'error'
  value: string | null
  source: SourceLocation | null
  candidates: Candidate[]
  issue?: FieldIssue
}

export const errorKeys = ['unsupported', 'invalidFile', 'tooLarge', 'oneFile', 'empty', 'noText', 'encrypted', 'unsafe', 'timeout', 'failed', 'invalidFields', 'clipboard', 'download'] as const
export type ErrorKey = typeof errorKeys[number]
export class ExtractorError extends Error {
  constructor(readonly key: ErrorKey) {
    super(key)
    this.name = 'ExtractorError'
  }
}

export function isExcel(format: DocumentFormat): format is ExcelFormat {
  return format === 'xls' || format === 'xlsx'
}
