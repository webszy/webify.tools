export type DocumentFormat = 'pdf' | 'docx' | 'xlsx' | 'pptx'

export interface MetadataEntry {
  /** Stable property location, independent of its value. */
  key: string
  /** Translation key under pages.documentMetadata.fields. */
  label: string
  /** Original property name, for custom and unrecognized properties. */
  name?: string
  value: string
  source: string
  removable: boolean
}

export type MetadataWarning = 'scope' | 'unknownProperties' | 'customXml' | 'embeddedMetadata' | 'relativeLinks' | 'pdfIdentifiers'

export interface InspectionResult {
  format: DocumentFormat
  metadata: MetadataEntry[]
  warnings: MetadataWarning[]
}

export interface RemovalResult extends InspectionResult {
  bytes: Uint8Array
  mime: string
  removedFields: MetadataEntry[]
  remainingFields: MetadataEntry[]
  verified: boolean
  status: 'verified' | 'partial'
}

export const documentFormats: readonly DocumentFormat[] = ['pdf', 'docx', 'xlsx', 'pptx']
export const documentAccept = '.pdf,.docx,.xlsx,.pptx'
export const documentMime: Record<DocumentFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}

export const METADATA_LIMITS = {
  fileBytes: 10 * 1024 * 1024,
  xmlBytes: 8 * 1024 * 1024,
  xmlDepth: 64,
  xmlNodes: 100_000,
  properties: 2048,
  propertyCharacters: 65_536,
  metadataCharacters: 2_000_000,
  pdfObjects: 100_000,
  pdfPages: 2000,
  taskMilliseconds: 30_000,
} as const

export const metadataErrorCodes = [
  'unsupported', 'empty', 'tooLarge', 'mismatch', 'invalidPdf', 'unsafeXml',
  'unsafeArchive', 'unsafeOffice', 'encrypted', 'signed', 'compliance',
  'macros', 'unsupportedXmp', 'verificationFailed', 'timeout', 'cancelled',
  'failed', 'downloadFailed', 'oneFile',
] as const
export type MetadataErrorCode = typeof metadataErrorCodes[number]

/** Public errors contain fixed codes, never document fragments or parser messages. */
export class MetadataError extends Error {
  constructor(readonly code: MetadataErrorCode) {
    super(code)
    this.name = 'MetadataError'
  }
}

export function publicMetadataError(cause: unknown): MetadataErrorCode {
  const message = cause instanceof Error ? cause.message : ''
  return metadataErrorCodes.includes(message as MetadataErrorCode) ? message as MetadataErrorCode : 'failed'
}

export function validateMetadata(entries: MetadataEntry[]): MetadataEntry[] {
  let characters = 0
  if (entries.length > METADATA_LIMITS.properties) throw new MetadataError('tooLarge')
  for (const entry of entries) {
    characters += entry.value.length + (entry.name?.length ?? 0) + entry.key.length
    if (entry.value.length > METADATA_LIMITS.propertyCharacters || characters > METADATA_LIMITS.metadataCharacters) {
      throw new MetadataError('tooLarge')
    }
  }
  return entries
}
