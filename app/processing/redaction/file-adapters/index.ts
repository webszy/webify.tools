import { applyRedactions, detectSensitiveData, validateRedactedText } from '../engine'
import type { RedactionMatch, RedactionOptions } from '../types'
import { assertTextLimit, REDACTION_LIMITS, RedactionError, validateOptions } from '../validation'
import { fileFormats, type FileDocument, type FileExportResult, type FileFormat, type FileScanResult, type SegmentUpdate } from './types'
import { preflightCompound } from './compound'

export function fileFormat(name: string): FileFormat {
  const extension = name.split('.').pop()?.toLowerCase()
  if (!name.includes('.') || !fileFormats.some(format => format === extension)) throw new RedactionError('invalidFile')
  return extension as FileFormat
}

export async function prepareFile(file: File): Promise<FileDocument> {
  if (!file.size || file.size > REDACTION_LIMITS.fileBytes) throw new RedactionError(file.size ? 'tooLarge' : 'invalidFile')
  const format = fileFormat(file.name), bytes = new Uint8Array(await file.arrayBuffer())
  let doc: FileDocument
  if (['txt', 'md', 'log'].includes(format)) doc = (await import('./text')).parsePlainText(bytes, format)
  else if (format === 'json') doc = (await import('./json')).parseJson(bytes)
  else if (format === 'csv') doc = (await import('./csv')).parseCsv(bytes)
  else if (format === 'docx') {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
      preflightCompound(bytes)
      const CFB = await import('cfb/cfb.js'), container = CFB.read(bytes, { type: 'array' })
      throw new RedactionError(CFB.find(container, 'EncryptedPackage') ? 'encrypted' : 'invalidFile')
    }
    doc = (await import('./docx')).parseDocx(bytes)
  }
  else if (format === 'doc') doc = await (await import('./doc')).parseLegacyDoc(bytes)
  else if (format === 'xlsx' || format === 'xls') doc = await (await import('./spreadsheet')).parseSpreadsheet(bytes, format)
  else throw new RedactionError('unsupportedOffice')
  let total = 0, metadata = 0
  for (const segment of doc.segments) {
    assertTextLimit(segment.text, !['txt', 'md', 'log'].includes(format)); total += segment.text.length
    for (const value of Object.values(segment.location)) {
      if (typeof value !== 'string') continue
      // Repeated JSON paths or sheet names must not amplify a small file into
      // unbounded review metadata, even when all scalar values are tiny.
      if (value.length > REDACTION_LIMITS.locationCharacters || (metadata += value.length) > REDACTION_LIMITS.metadataCharacters) throw new RedactionError('tooLarge')
    }
  }
  if (total > REDACTION_LIMITS.textCharacters || doc.segments.length > REDACTION_LIMITS.segments) throw new RedactionError('tooLarge')
  return doc
}

export function scanDocument(doc: FileDocument, options: RedactionOptions): FileScanResult {
  validateOptions(options)
  const matches: RedactionMatch[] = []
  for (const segment of doc.segments) {
    matches.push(...detectSensitiveData(segment.text, options, { sourceId: segment.id, location: segment.location, sensitiveField: segment.sensitiveField }))
    if (matches.length > REDACTION_LIMITS.matches) throw new RedactionError('tooManyMatches')
  }
  return { kind: 'file-scan', matches, warnings: doc.warnings, outputFormat: doc.outputFormat, mime: doc.mime, confirmation: doc.confirmation, segmentCount: doc.segments.length }
}

export async function exportDocument(doc: FileDocument, originalMatches: readonly RedactionMatch[], decisions: Record<string, 'keep' | 'redact'>, options: RedactionOptions, confirmed: boolean): Promise<FileExportResult> {
  validateOptions(options)
  if (doc.confirmation && !confirmed) throw new RedactionError('confirmationRequired')
  const matches = originalMatches.map(match => ({ ...match, decision: decisions[match.id] ?? match.decision }))
  const bySource = new Map<string, RedactionMatch[]>()
  for (const match of matches) {
    const group = bySource.get(match.sourceId) ?? []
    group.push(match); bySource.set(match.sourceId, group)
  }
  const updates = new Map<string, SegmentUpdate>()
  for (const segment of doc.segments) {
    const selected = bySource.get(segment.id) ?? []
    const text = applyRedactions(segment.text, selected, options)
    validateRedactedText(segment.text, text, selected, options)
    updates.set(segment.id, { text, matches: selected, options })
  }
  const bytes = await doc.write(updates)
  if (!bytes.length || bytes.length > REDACTION_LIMITS.zipTotalBytes) throw new RedactionError('validationFailed')
  await doc.verify(bytes, updates)
  return { kind: 'file-export', bytes, outputFormat: doc.outputFormat, mime: doc.mime, preview: [...updates.values()].map(update => update.text).join('\n').slice(0, REDACTION_LIMITS.previewCharacters), keptCount: matches.filter(match => match.decision === 'keep').length }
}
