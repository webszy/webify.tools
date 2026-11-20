import { signatureFormat } from '../document-viewer/detect'
import { fileExtension } from '../file-text/detect'
import type { WordBlock } from '../file-text/word-blocks'
import { RedactionError } from '../redaction/validation'
import { extensions, ExtractorError, isExcel, limits, type DocumentExtension, type DocumentFormat, type DocumentModel } from './types'

export function selectedFormat(file: File): DocumentFormat {
  if (!file.size) throw new ExtractorError('empty')
  if (file.size > limits.bytes) throw new ExtractorError('tooLarge')
  const extension = fileExtension(file.name) as DocumentExtension
  if (!extensions.includes(extension)) throw new ExtractorError('unsupported')
  return extension === 'markdown' ? 'md' : extension
}

function validateWord(blocks: WordBlock[]) {
  let characters = 0
  let count = 0
  let hasText = false
  function walk(items: WordBlock[]) {
    for (const block of items) {
      if (++count > limits.blocks) throw new ExtractorError('tooLarge')
      if (block.kind === 'table') {
        for (const row of block.rows) {
          if ((count += row.length) > limits.blocks) throw new ExtractorError('tooLarge')
          for (const cell of row) walk(cell.blocks)
        }
      }
      else {
        hasText ||= Boolean(block.text.trim())
        if ((characters += block.text.length) > limits.characters || block.text.length > 32767
          || (count += block.text.split('\n').length - 1) > limits.blocks) throw new ExtractorError('tooLarge')
      }
    }
  }
  walk(blocks)
  if (!hasText) throw new ExtractorError('noText')
}

function officeError(cause: unknown) {
  if (cause instanceof ExtractorError) return cause
  if (cause instanceof RedactionError) {
    if (cause.code === 'encrypted' || cause.code === 'tooLarge') return new ExtractorError(cause.code)
    if (cause.code === 'unsafeArchive' || cause.code === 'unsafeOffice') return new ExtractorError('unsafe')
    if (cause.code === 'unsupportedOffice') return new ExtractorError('unsupported')
  }
  if (cause instanceof Error && cause.message === 'tooLarge') return new ExtractorError('tooLarge')
  if (cause instanceof Error && /password|encrypted/i.test(cause.message)) return new ExtractorError('encrypted')
  return new ExtractorError('invalidFile')
}

export async function parseLocalDocument(format: Exclude<DocumentFormat, 'pdf'>, bytes: Uint8Array): Promise<DocumentModel> {
  if (!bytes.length) throw new ExtractorError('empty')
  if (bytes.length > limits.bytes) throw new ExtractorError('tooLarge')
  const signature = signatureFormat(bytes)
  try {
    if (format === 'txt' || format === 'md') {
      if (signature !== 'text') throw new ExtractorError('invalidFile')
      const { decodeText } = await import('../redaction/file-adapters/encoding')
      const { text } = decodeText(bytes)
      const rawLines = text.split(/\r\n?|\n/)
      if (rawLines.length > limits.blocks || rawLines.some(line => line.length > 32767)) throw new ExtractorError('tooLarge')
      const lines = format === 'md' ? (await import('../file-text/markdown')).markdownToSourceLines(text) : rawLines
      if (!lines.some(line => line.trim())) throw new ExtractorError('noText')
      return { format, lines }
    }
    if (signature === 'doc' && (format === 'docx' || format === 'xlsx')) {
      const { preflightCompound } = await import('../redaction/file-adapters/compound')
      const CFB = await import('cfb/cfb.js')
      preflightCompound(bytes)
      const container = CFB.read(bytes, { type: 'array' })
      throw new ExtractorError(CFB.find(container, 'EncryptedPackage') ? 'encrypted' : 'invalidFile')
    }
    if (isExcel(format)) {
      if (format === 'xls' ? signature !== 'doc' : signature !== 'zip') throw new ExtractorError('invalidFile')
      const { readSpreadsheetModel } = await import('./spreadsheet')
      return await readSpreadsheetModel(format, bytes)
    }
    if (signature !== format) throw new ExtractorError('invalidFile')
    let blocks: WordBlock[]
    if (format === 'doc') {
      const { preflightCompound } = await import('../redaction/file-adapters/compound')
      const { readLegacyWordBlocks } = await import('../file-text/doc-structure')
      preflightCompound(bytes)
      blocks = await readLegacyWordBlocks(bytes, limits.characters, limits.blocks)
    }
    else {
      const { readDocxBody } = await import('../redaction/file-adapters/docx')
      blocks = readDocxBody(bytes)
    }
    validateWord(blocks)
    return { format, blocks }
  }
  catch (cause) {
    throw officeError(cause)
  }
}
