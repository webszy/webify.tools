import type { TextStats } from '../text-stats/types'

/**
 * Contract for the File Word Counter extraction layer.
 *
 * This module never counts anything. It only turns a file into plain text and
 * hands that text to `analyzeText()` from `../text-stats/analyze`, so the Text
 * Word Counter and the File Word Counter share one statistics engine.
 */
export const FILE_TEXT_FORMATS = ['pdf', 'doc', 'docx', 'txt', 'md'] as const

export type FileTextFormat = typeof FILE_TEXT_FORMATS[number]

/** Plain text plus the format-specific facts the page can display. */
export interface FileTextExtraction {
  /** Format detected from the file name. */
  format: FileTextFormat
  /** Plain text, ready for `analyzeText()`. Never pre-counted here. */
  text: string
  /** Only set for PDFs: the number of pages in the document. */
  pageCount?: number
}

/** Extraction result joined with the shared statistics engine output. */
export interface FileTextResult extends FileTextExtraction {
  stats: TextStats
}

/** Guard for browser memory: larger files are rejected instead of crashing the tab. */
export const FILE_TEXT_MAX_BYTES = 50 * 1024 * 1024
