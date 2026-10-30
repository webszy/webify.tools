import type { RedactionMatch, RedactionOptions, TextSegment } from '../types'

export const fileFormats = ['txt', 'md', 'log', 'json', 'csv', 'doc', 'docx', 'xls', 'xlsx'] as const
export type FileFormat = typeof fileFormats[number]
export type WarningCode = 'officeRebuild' | 'docConversion' | 'spreadsheetRebuild' | 'formulaMissing' | 'hiddenSheets'
  | 'csvFormulas' | 'nonString' | 'numericCells' | 'metadataRemoved' | 'officeStories' | 'jsonKeys'
export interface SegmentUpdate { text: string, matches: RedactionMatch[], options: RedactionOptions }
export interface FileDocument {
  format: FileFormat
  outputFormat: FileFormat
  mime: string
  segments: TextSegment[]
  warnings: WarningCode[]
  confirmation: 'rebuild' | 'docx' | 'json' | null
  write(updates: ReadonlyMap<string, SegmentUpdate>): Promise<Uint8Array>
  /** Return the actual output's processable content; compare it with expected updates. */
  verify(bytes: Uint8Array, updates: ReadonlyMap<string, SegmentUpdate>): Promise<void>
}

export interface FileScanResult {
  kind: 'file-scan'
  matches: RedactionMatch[]
  warnings: WarningCode[]
  outputFormat: FileFormat
  mime: string
  confirmation: FileDocument['confirmation']
  segmentCount: number
}
export interface FileExportResult {
  kind: 'file-export'
  bytes: Uint8Array
  outputFormat: FileFormat
  mime: string
  preview: string
  keptCount: number
}
