import { hasPdfSignature } from '../pdf/info'
import { documentFormats, documentMime, METADATA_LIMITS, MetadataError, type DocumentFormat, type InspectionResult, type RemovalResult } from './types'

export function documentFormat(name: string, bytes: Uint8Array): DocumentFormat {
  const extension = name.split('.').pop()?.toLowerCase()
  if (!name.includes('.') || !documentFormats.includes(extension as DocumentFormat)) throw new MetadataError('unsupported')
  if (!bytes.length) throw new MetadataError('empty')
  const format = extension as DocumentFormat
  const pdf = hasPdfSignature(bytes)
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4
  const compound = bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
  if (compound && format !== 'pdf') throw new MetadataError('encrypted')
  if (format === 'pdf' ? !pdf || zip : !zip) throw new MetadataError('mismatch')
  return format
}

export async function inspectDocument(bytes: Uint8Array, format: DocumentFormat): Promise<InspectionResult> {
  if (format === 'pdf') return (await import('./pdf')).inspectPdf(bytes)
  return (await import('./ooxml')).inspectOffice(bytes, format)
}

/** Verification is a fresh read of the saved bytes, independent from the mutating adapter. */
export async function verifyDocument(original: Uint8Array, output: Uint8Array, before: InspectionResult): Promise<InspectionResult> {
  if (!output.length) throw new MetadataError('verificationFailed')
  try {
    const after = await inspectDocument(output, before.format)
    if (before.format === 'pdf') await (await import('./pdf')).verifyPdfStructure(original, output)
    else (await import('./ooxml')).verifyOfficeStructure(original, output, before.format)
    return after
  }
  catch (cause) {
    if (cause instanceof MetadataError && cause.code === 'verificationFailed') throw cause
    throw new MetadataError('verificationFailed')
  }
}

export async function removeDocumentMetadata(bytes: Uint8Array, format: DocumentFormat, onStage?: (stage: 'removing' | 'verifying') => void): Promise<RemovalResult> {
  const before = await inspectDocument(bytes, format)
  onStage?.('removing')
  const output = format === 'pdf'
    ? await (await import('./pdf')).cleanPdf(bytes)
    : (await import('./ooxml')).cleanOffice(bytes, format)
  onStage?.('verifying')
  const after = await verifyDocument(bytes, output, before)
  const verified = after.metadata.every(entry => !entry.removable)
  const remainingKeys = new Set(after.metadata.map(entry => entry.key))
  return {
    ...after,
    bytes: output,
    mime: documentMime[format],
    removedFields: before.metadata.filter(entry => entry.removable && !remainingKeys.has(entry.key)),
    remainingFields: after.metadata,
    verified,
    status: verified ? 'verified' : 'partial',
  }
}

export async function readDocumentFile(file: File): Promise<{ bytes: Uint8Array, format: DocumentFormat }> {
  if (!file.size) throw new MetadataError('empty')
  if (file.size > METADATA_LIMITS.fileBytes) throw new MetadataError('tooLarge')
  const bytes = new Uint8Array(await file.arrayBuffer())
  return { bytes, format: documentFormat(file.name, bytes) }
}
