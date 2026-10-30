import { decodeText, encodeText } from './encoding'
import type { FileDocument, FileFormat } from './types'
import { RedactionError } from '../validation'

export function parsePlainText(bytes: Uint8Array, format: FileFormat): FileDocument {
  const source = decodeText(bytes)
  return {
    format, outputFormat: format, mime: format === 'md' ? 'text/markdown' : 'text/plain', warnings: [], confirmation: null,
    segments: [{ id: 'text', text: source.text, location: { kind: 'text' } }],
    async write(updates) { return encodeText(updates.get('text')!.text, source) },
    async verify(output, updates) {
      const decoded = decodeText(output)
      if (decoded.text !== updates.get('text')!.text || decoded.encoding !== source.encoding || decoded.bom !== source.bom) throw new RedactionError('validationFailed')
    },
  }
}
