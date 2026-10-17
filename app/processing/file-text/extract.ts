import { ProcessingError } from '../errors'
import { decodeTextBytes } from '../document-viewer/text'
import { analyzeText } from '../text-stats/analyze'
import type { TextStats } from '../text-stats/types'
import { detectFileFormat } from './detect'
import { extractDocxText } from './docx'
import { extractLegacyDocText } from './doc'
import { markdownToPlainText } from './markdown'
import {
  DOC_NO_TEXT_MESSAGE,
  EMPTY_FILE_MESSAGE,
  FILE_READ_FAILED_MESSAGE,
  FILE_TOO_LARGE_MESSAGE,
  UNSUPPORTED_FILE_MESSAGE,
} from './messages'
import { extractPdfText } from './pdf'
import type { FileTextExtraction, FileTextResult } from './types'

/**
 * File → plain text → shared statistics.
 *
 * The only statistics call in this whole folder is `analyzeText()` below. Every
 * parser is loaded on demand, so the Text Word Counter never pays for PDF, DOC
 * or DOCX support it does not use.
 */

/** Guard for browser memory: larger files are rejected instead of crashing the tab. */
export const FILE_TEXT_MAX_BYTES = 50 * 1024 * 1024

/** Coarse progress steps, reported so the page can show honest status text. */
export type FileTextPhase = 'reading' | 'extracting' | 'counting'

export interface ExtractFileTextOptions {
  signal?: AbortSignal
  onPhase?: (phase: FileTextPhase) => void
}

async function readBytes(file: File): Promise<Uint8Array> {
  try {
    return new Uint8Array(await file.arrayBuffer())
  }
  catch (cause) {
    throw new ProcessingError('invalid-input', FILE_READ_FAILED_MESSAGE, { cause })
  }
}

async function readText(file: File): Promise<string> {
  try {
    return decodeTextBytes(await readBytes(file))
  }
  catch (cause) {
    throw new ProcessingError('invalid-input', FILE_READ_FAILED_MESSAGE, { cause })
  }
}

/**
 * Turn one supported file into plain text.
 *
 * Failure is always an error, never an empty document: a parser that cannot find
 * text must not be reported as a result of `0 words`.
 */
export async function extractFileText(file: File, options: ExtractFileTextOptions = {}): Promise<FileTextExtraction> {
  const { signal, onPhase } = options
  const format = detectFileFormat(file.name, file.type)
  if (!format) throw new ProcessingError('unsupported-format', UNSUPPORTED_FILE_MESSAGE)
  if (file.size === 0) throw new ProcessingError('invalid-input', EMPTY_FILE_MESSAGE)
  if (file.size > FILE_TEXT_MAX_BYTES) throw new ProcessingError('invalid-input', FILE_TOO_LARGE_MESSAGE)

  if (format === 'txt' || format === 'md') {
    onPhase?.('reading')
    const raw = await readText(file)
    onPhase?.('extracting')
    const text = format === 'md' ? markdownToPlainText(raw) : raw
    if (!text.trim()) throw new ProcessingError('invalid-input', EMPTY_FILE_MESSAGE)
    return { format, text }
  }

  onPhase?.('reading')
  const bytes = await readBytes(file)
  onPhase?.('extracting')

  if (format === 'pdf') {
    const result = await extractPdfText(bytes, signal)
    return { format, text: result.text, pageCount: result.pageCount }
  }

  if (format === 'docx') return { format, text: await extractDocxText(bytes) }

  const text = await extractLegacyDocText(bytes)
  if (!text.trim()) throw new ProcessingError('invalid-input', DOC_NO_TEXT_MESSAGE)
  return { format, text }
}

/**
 * The File Word Counter pipeline end to end: extract text, then hand it to the
 * same `analyzeText()` engine the Text Word Counter uses.
 */
export async function analyzeFileText(file: File, options: ExtractFileTextOptions = {}): Promise<FileTextResult> {
  const extraction = await extractFileText(file, options)
  options.onPhase?.('counting')
  const stats: TextStats = analyzeText(extraction.text)
  return { ...extraction, stats }
}
