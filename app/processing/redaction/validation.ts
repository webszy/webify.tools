import type { RedactionOptions } from './types'

export const REDACTION_LIMITS = {
  fileBytes: 10 * 1024 * 1024,
  textCharacters: 2_000_000,
  segmentCharacters: 500_000,
  locationCharacters: 4096,
  metadataCharacters: 2_000_000,
  mainThreadCharacters: 40_000,
  matches: 10_000,
  segments: 50_000,
  zipEntries: 2048,
  zipEntryBytes: 12 * 1024 * 1024,
  zipTotalBytes: 64 * 1024 * 1024,
  zipRatio: 200,
  xmlDepth: 128,
  xmlNodes: 200_000,
  wordDepth: 32,
  tokenCharacters: 32_768,
  previewCharacters: 20_000,
  sheets: 64,
  cells: 100_000,
  cellCharacters: 32_767,
  sheetArea: 2_000_000,
  taskMilliseconds: 30_000,
  replacementCharacters: 128,
} as const

export const redactionErrorCodes = ['noTypes', 'tooLarge', 'tooManyMatches', 'invalidOptions', 'invalidRange',
  'invalidFile', 'encoding', 'encrypted', 'unsafeArchive', 'invalidJson', 'invalidCsv',
  'unsafeOffice', 'unsupportedOffice', 'confirmationRequired', 'validationFailed', 'timeout', 'cancelled', 'failed'] as const
export type RedactionErrorCode = typeof redactionErrorCodes[number]

/** Error messages are fixed identifiers; parsers must never leak input into errors. */
export class RedactionError extends Error {
  constructor(readonly code: RedactionErrorCode) { super(code); this.name = 'RedactionError' }
}

export function publicRedactionError(cause: unknown): RedactionErrorCode {
  return cause instanceof Error && redactionErrorCodes.some(code => code === cause.message) ? cause.message as RedactionErrorCode : 'failed'
}

export function validateOptions(options: RedactionOptions): void {
  if (!['replace', 'partial', 'custom'].includes(options.style)
    || !Array.isArray(options.detectionTypes)
    || options.detectionTypes.some(type => !['email', 'phone', 'ip', 'card', 'token'].includes(type))) throw new RedactionError('invalidOptions')
  if (options.style === 'custom') {
    // XML 1.0 and text/CSV export share the same conservative replacement rule.
    // eslint-disable-next-line no-control-regex
    if (!options.replacement.trim() || [...options.replacement].length > REDACTION_LIMITS.replacementCharacters || /[\u0000-\u001f\u007f\uD800-\uDFFF\uFFFE\uFFFF]/u.test(options.replacement)) throw new RedactionError('invalidOptions')
  }
}

export function assertTextLimit(text: string, segment = false): void {
  if (text.length > (segment ? REDACTION_LIMITS.segmentCharacters : REDACTION_LIMITS.textCharacters)) throw new RedactionError('tooLarge')
}

export function assertRange(text: string, start: number, end: number): void {
  const insidePair = (offset: number) => offset > 0 && offset < text.length
    && /[\uD800-\uDBFF]/.test(text[offset - 1]!) && /[\uDC00-\uDFFF]/.test(text[offset]!)
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > text.length || insidePair(start) || insidePair(end)) throw new RedactionError('invalidRange')
}

export function isSensitiveField(name: string): boolean {
  return /^(?:api[-_ ]?key|access[-_ ]?token|refresh[-_ ]?token|auth(?:orization)?|bearer|token|password|passwd|secret|client[-_ ]?secret|private[-_ ]?key)$/i.test(name.trim())
}
