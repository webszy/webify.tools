import assert from 'node:assert/strict'
import test from 'node:test'
import { degrees, PDFDocument } from 'pdf-lib'
import { ProcessingError } from '../errors'
import { mergePdfBytes } from '../merge-pdf/merge'
import { hasPdfSignature, PDF_PASSWORD_MESSAGE, PDF_UNREADABLE_MESSAGE, readPdfInfo } from './info'
import { splitPageLabel, splitPdfFilename } from './names'
import { everyPageGroups } from '../split-pdf/ranges'
import { splitPdfBytes } from '../split-pdf/split'

async function makePdf(pages: { width: number, height: number, rotation?: number }[]): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  for (const spec of pages) {
    const page = document.addPage([spec.width, spec.height])
    if (spec.rotation) page.setRotation(degrees(spec.rotation))
  }
  return document.save()
}

async function pageFacts(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes)
  return document.getPages().map(page => ({
    width: page.getSize().width,
    height: page.getSize().height,
    rotation: page.getRotation().angle,
  }))
}

function fileFrom(bytes: Uint8Array, name: string, type = 'application/pdf') {
  return new File([new Uint8Array(bytes)], name, { type })
}

const encryptedPdf = new TextEncoder().encode(`%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << >> >>
endobj
4 0 obj
<< /Filter /Standard /V 1 /R 2 /O <00000000000000000000000000000000> /U <00000000000000000000000000000000> /P -4 >>
endobj
trailer
<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>
startxref
0
%%EOF
`)

test('signature accepts a PDF header in the first 1024 bytes and rejects other bytes', () => {
  assert.equal(hasPdfSignature(new TextEncoder().encode('%PDF-1.7')), true)
  const padded = new Uint8Array(20)
  padded.set(new TextEncoder().encode('%PDF-'), 5)
  assert.equal(hasPdfSignature(padded), true)
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, 0x25, 0x50, 0x44, 0x46, 0x2d])
  assert.equal(hasPdfSignature(bom), true)
  const late = new Uint8Array(1030)
  late.set(new TextEncoder().encode('%PDF-'), 1024)
  assert.equal(hasPdfSignature(late), false)
  assert.equal(hasPdfSignature(new TextEncoder().encode('%PNG')), false)
  assert.equal(hasPdfSignature(new Uint8Array()), false)
})

test('readPdfInfo counts pages for an empty MIME type and rejects corrupt or encrypted PDFs', async () => {
  const bytes = await makePdf([{ width: 200, height: 100 }, { width: 210, height: 110 }])
  const info = await readPdfInfo(fileFrom(bytes, 'scan.pdf', ''))
  assert.equal(info.pageCount, 2)
  await assert.rejects(readPdfInfo(fileFrom(new TextEncoder().encode('%PDF-1.4\nnot a pdf'), 'broken.pdf')), (error: unknown) => {
    assert.ok(error instanceof ProcessingError)
    assert.equal(error.message, PDF_UNREADABLE_MESSAGE)
    return true
  })
  await assert.rejects(readPdfInfo(fileFrom(encryptedPdf, 'secret.pdf')), (error: unknown) => {
    assert.ok(error instanceof ProcessingError)
    assert.equal(error.code, 'unsupported-format')
    assert.equal(error.message, PDF_PASSWORD_MESSAGE)
    return true
  })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(readPdfInfo(fileFrom(bytes, 'scan.pdf'), controller.signal), (error: unknown) => {
    assert.ok(error instanceof ProcessingError)
    assert.equal(error.code, 'cancelled')
    return true
  })
})

test('merge keeps source order, page count, size, and rotation', async () => {
  const first = await makePdf([
    { width: 200, height: 100 },
    { width: 220, height: 120, rotation: 90 },
  ])
  const second = await makePdf([
    { width: 300, height: 400 },
    { width: 310, height: 410 },
    { width: 320, height: 420 },
  ])
  const forward = await mergePdfBytes([first, second])
  assert.equal(forward.pageCount, 5)
  assert.equal(hasPdfSignature(forward.bytes), true)
  assert.deepEqual(await pageFacts(forward.bytes), [
    { width: 200, height: 100, rotation: 0 },
    { width: 220, height: 120, rotation: 90 },
    { width: 300, height: 400, rotation: 0 },
    { width: 310, height: 410, rotation: 0 },
    { width: 320, height: 420, rotation: 0 },
  ])
  const reversed = await mergePdfBytes([second, first])
  assert.equal(reversed.pageCount, 5)
  assert.deepEqual((await pageFacts(reversed.bytes)).map(page => page.width), [300, 310, 320, 200, 220])
  const duplicated = await mergePdfBytes([first, first])
  assert.equal(duplicated.pageCount, 4)
  assert.deepEqual((await pageFacts(duplicated.bytes)).map(page => page.width), [200, 220, 200, 220])
})

test('merge reports real copy progress and rejects unreadable, encrypted, or cancelled input', async () => {
  const first = await makePdf([{ width: 100, height: 100 }])
  const second = await makePdf([{ width: 120, height: 80 }, { width: 140, height: 80 }])
  const stages: string[] = []
  const values: number[] = []
  await mergePdfBytes([first, second], {
    onProgress: (progress) => {
      stages.push(progress.stage ?? '')
      values.push(progress.value)
    },
  })
  assert.ok(stages.includes('Reading PDFs…') || stages.includes('reading'))
  assert.ok(stages.includes('combining'))
  assert.ok(stages.includes('saving'))
  assert.ok(values.some(value => value > 0 && value < 1))
  assert.equal(values.at(-1), 1)
  await assert.rejects(mergePdfBytes([first]), (error: unknown) => error instanceof ProcessingError && error.message === 'Add at least one more PDF.')
  await assert.rejects(mergePdfBytes([first, new TextEncoder().encode('%PDF-')]), (error: unknown) => error instanceof ProcessingError && error.message === PDF_UNREADABLE_MESSAGE)
  await assert.rejects(mergePdfBytes([first, encryptedPdf]), (error: unknown) => error instanceof ProcessingError && error.message === PDF_PASSWORD_MESSAGE)
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(mergePdfBytes([first, second], { signal: controller.signal }), (error: unknown) => error instanceof ProcessingError && error.code === 'cancelled')
})

test('split every page and custom ranges preserve page counts, order, and dimensions', async () => {
  const source = await makePdf([
    { width: 100, height: 200 },
    { width: 110, height: 210, rotation: 90 },
    { width: 120, height: 220 },
    { width: 130, height: 230 },
    { width: 140, height: 240 },
    { width: 150, height: 250 },
  ])
  const every = await splitPdfBytes(source, everyPageGroups(6))
  assert.equal(every.length, 6)
  for (const [index, part] of every.entries()) {
    assert.deepEqual(part.pages, [index + 1])
    const [page] = await pageFacts(part.bytes)
    assert.equal(page?.width, 100 + index * 10)
    assert.equal(page?.rotation, index === 1 ? 90 : 0)
  }
  const custom = await splitPdfBytes(source, [[1, 2], [3, 4, 5], [6]])
  assert.deepEqual(custom.map(part => part.pages), [[1, 2], [3, 4, 5], [6]])
  assert.deepEqual(await Promise.all(custom.map(async part => (await pageFacts(part.bytes)).map(page => page.width))), [
    [100, 110],
    [120, 130, 140],
    [150],
  ])
  const reordered = await splitPdfBytes(source, [[5, 6], [1, 2]])
  assert.deepEqual(await Promise.all(reordered.map(async part => (await pageFacts(part.bytes)).map(page => page.width))), [
    [140, 150],
    [100, 110],
  ])
  await assert.rejects(splitPdfBytes(source, [[1, 2], [2, 3]]), (error: unknown) => error instanceof ProcessingError && error.message === 'Page ranges overlap.')
  await assert.rejects(splitPdfBytes(encryptedPdf, [[1]]), (error: unknown) => error instanceof ProcessingError && error.message === PDF_PASSWORD_MESSAGE)
})

test('split filenames and labels follow the page groups', () => {
  assert.equal(splitPdfFilename('report.pdf', [1]), 'report-page-1.pdf')
  assert.equal(splitPdfFilename('report.PDF', [2]), 'report-page-2.pdf')
  assert.equal(splitPdfFilename('my report.pdf', [1, 2, 3]), 'my report-pages-1-3.pdf')
  assert.equal(splitPdfFilename('folder/report.pdf', [8, 9, 10]), 'report-pages-8-10.pdf')
  assert.equal(splitPdfFilename('../secret.pdf', [5]), 'secret-page-5.pdf')
  assert.equal(splitPdfFilename('.pdf', [1]), 'document-page-1.pdf')
  assert.equal(splitPageLabel([5]), 'Page 5')
  assert.equal(splitPageLabel([1, 2, 3]), 'Pages 1–3')
  assert.equal(splitPageLabel([8, 9, 10]), 'Pages 8–10')
})
