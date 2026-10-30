import { extractLegacyDocText, parsePieceTable } from '../../file-text/doc'
import { REDACTION_LIMITS, RedactionError } from '../validation'
import { buildTextDocx, docxTextSegments } from './docx'
import type { FileDocument } from './types'
import { preflightCompound } from './compound'

export async function parseLegacyDoc(bytes: Uint8Array): Promise<FileDocument> {
  if (![0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((byte, i) => bytes[i] === byte)) throw new RedactionError('invalidFile')
  preflightCompound(bytes)
  try {
    const CFB = await import('cfb/cfb.js')
    const container = CFB.read(bytes, { type: 'array' })
    if (CFB.find(container, 'EncryptedPackage') || CFB.find(container, 'EncryptionInfo')) throw new RedactionError('encrypted')
    const entry = CFB.find(container, 'WordDocument')
    if (!entry?.content) throw new RedactionError('invalidFile')
    const word = new Uint8Array(entry.content as Uint8Array), view = new DataView(word.buffer, word.byteOffset, word.byteLength)
    if (word.length < 512 || view.getUint16(0, true) !== 0xa5ec) throw new RedactionError('invalidFile')
    const flags = view.getUint16(0x0a, true)
    if (flags & 0x0100) throw new RedactionError('encrypted')
    const tableEntry = CFB.find(container, flags & 0x0200 ? '1Table' : '0Table')
    if (!tableEntry?.content) throw new RedactionError('invalidFile')
    const pieces = parsePieceTable(word, new Uint8Array(tableEntry.content as Uint8Array))
    let expectedStart = 0
    for (const piece of pieces) {
      if (piece.start !== expectedStart || piece.offset + (piece.end - piece.start) * piece.bytesPerChar > word.length || piece.end > REDACTION_LIMITS.textCharacters) throw new RedactionError('invalidFile')
      expectedStart = piece.end
    }
    const bodyLength = view.getUint32(0x4c, true)
    if (!bodyLength) throw new RedactionError('unsupportedOffice')
    if (bodyLength > expectedStart) throw new RedactionError('invalidFile')
    const text = await extractLegacyDocText(bytes)
    if (!text.trim()) throw new RedactionError('unsupportedOffice')
    const lines = text.split('\n')
    const segments = lines.map((value, i) => ({ id: `doc:${i}`, text: value, location: { kind: 'word' as const, part: 'WordDocument', paragraph: i + 1 } }))
    return {
      format: 'doc', outputFormat: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      segments, warnings: ['docConversion', 'officeRebuild', 'metadataRemoved'], confirmation: 'docx',
      async write(updates) { return buildTextDocx(segments.map(segment => updates.get(segment.id)!.text)) },
      async verify(output, updates) {
        const actual = docxTextSegments(output), expected = segments.map(segment => updates.get(segment.id)!.text)
        if (actual.length !== expected.length || actual.some((value, i) => value !== expected[i])) throw new RedactionError('validationFailed')
      },
    }
  }
  catch (cause) {
    if (cause instanceof RedactionError) throw cause
    if (cause instanceof Error && /password|encrypt/i.test(cause.message)) throw new RedactionError('encrypted')
    throw new RedactionError('invalidFile')
  }
}
