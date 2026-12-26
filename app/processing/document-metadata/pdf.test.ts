import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { EncryptedPDFError, PDFDocument, PDFName } from 'pdf-lib'
import { inspectDocument, removeDocumentMetadata } from './engine'
import { METADATA_LIMITS, MetadataError, publicMetadataError, type MetadataErrorCode } from './types'

const hasCode = (code: MetadataErrorCode) => (cause: unknown) =>
  cause instanceof MetadataError && cause.code === code && cause.message === code && publicMetadataError(cause) === code

test('PDF rejects a password-protected file before inspection or removal can produce output', async () => {
  // pypdf 6.21.4, one blank 612 × 792 page, AES-128, public test password "webify-test-only".
  const input = await readFile(new URL('./fixtures/password-protected.pdf', import.meta.url))
  const original = Buffer.from(input)
  const stages: string[] = []
  await assert.rejects(inspectDocument(input, 'pdf'), hasCode('encrypted'))
  await assert.rejects(removeDocumentMetadata(input, 'pdf', stage => stages.push(stage)), hasCode('encrypted'))
  assert.deepEqual(stages, [])
  assert.deepEqual(input, original)
})

test('PDF rejects a malformed object containing encryption-related text as invalid', async () => {
  const input = new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<< /Title (is encrypted)\nendobj\n%%EOF')
  await assert.rejects(inspectDocument(input, 'pdf'), hasCode('invalidPdf'))
  await assert.rejects(removeDocumentMetadata(input, 'pdf'), hasCode('invalidPdf'))
})

test('PDF strict loader does not classify a partial match in a parser error as encryption', async (t) => {
  const load = t.mock.method(PDFDocument, 'load', async () => {
    throw new Error(`Invalid object containing: ${new EncryptedPDFError().message}`)
  })
  await assert.rejects(inspectDocument(new TextEncoder().encode('%PDF-1.7'), 'pdf'), hasCode('invalidPdf'))
  assert.equal(load.mock.callCount(), 1)
  assert.deepEqual(load.mock.calls[0]!.arguments[1], { updateMetadata: false, ignoreEncryption: false, throwOnInvalidObject: true })
})

test('PDF page limit remains a size error', async () => {
  const document = await PDFDocument.create({ updateMetadata: false })
  for (let i = 0; i <= METADATA_LIMITS.pdfPages; i++) document.addPage()
  await assert.rejects(inspectDocument(await document.save(), 'pdf'), hasCode('tooLarge'))
})

test('PDF object limit includes direct objects inside arrays', async () => {
  const document = await PDFDocument.create({ updateMetadata: false })
  document.addPage()
  const row = Array.from({ length: 1000 }, (_, i) => i)
  const rows = Array.from({ length: Math.ceil(METADATA_LIMITS.pdfObjects / row.length) }, () => row)
  document.catalog.set(PDFName.of('Data'), document.context.obj(rows))
  await assert.rejects(inspectDocument(await document.save(), 'pdf'), hasCode('tooLarge'))
})
