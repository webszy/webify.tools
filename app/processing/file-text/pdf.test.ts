import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { PDF_NO_TEXT_MESSAGE, PDF_UNREADABLE_MESSAGE } from './messages'
import { extractPdfText, pdfItemsToText, type PdfTextItem } from './pdf'

const fixture = (name: string) => readFile(new URL(`./fixtures/${name}`, import.meta.url))

/** A PDF.js text item on the given baseline, at the given horizontal offset. */
const item = (str: string, x: number, y: number, width = 30, size = 12): PdfTextItem => ({
  str,
  width,
  transform: [size, 0, 0, size, x, y],
})

test('joins runs on one baseline into one line', () => {
  assert.equal(pdfItemsToText([item('Hello', 10, 700), item('world', 10, 700)]), 'Helloworld')
})

test('turns a visible horizontal gap into a space', () => {
  // Previous run ends at 10 + 30 = 40; the next one starts well past it.
  assert.equal(pdfItemsToText([item('Hello', 10, 700), item('world', 45, 700)]), 'Hello world')
  // A gap smaller than a quarter of the font size is letter spacing, not a word break.
  assert.equal(pdfItemsToText([item('Hel', 10, 700), item('lo', 42, 700)]), 'Hello')
})

test('starts a new line when the baseline moves', () => {
  assert.equal(pdfItemsToText([item('First', 10, 700), item('Second', 10, 680)]), 'First\nSecond')
  // A tiny vertical jitter is still the same line.
  assert.equal(pdfItemsToText([item('First', 10, 700), item('Second', 45, 699)]), 'First Second')
})

test('honours the explicit end-of-line flag and resets the run state', () => {
  assert.equal(pdfItemsToText([{ ...item('A', 10, 700), hasEOL: true }, item('B', 10, 700)]), 'A\nB')
  // After an EOL the previous width must not leak into the next gap test.
  assert.equal(pdfItemsToText([{ ...item('A', 10, 700), hasEOL: true }, item('B', 12, 700)]), 'A\nB')
})

test('never emits a blank line or a leading space', () => {
  assert.equal(pdfItemsToText([item('', 10, 700), item('A', 10, 700)]), 'A')
  assert.equal(pdfItemsToText([item('A', 10, 700), item('', 90, 700), item('B', 10, 680)]), 'A\nB')
  assert.equal(pdfItemsToText([{ ...item('A', 10, 700), hasEOL: true }, { ...item('B', 10, 680), hasEOL: true }]), 'A\nB\n')
  assert.equal(pdfItemsToText([]), '')
})

test('copes with items that carry no position', () => {
  assert.equal(pdfItemsToText([{ str: 'A' }, { str: 'B' }]), 'AB')
  assert.equal(pdfItemsToText([item('A', 10, 700), { str: 'B' }]), 'AB')
})

test('extracts every page of a PDF with a text layer', async () => {
  const result = await extractPdfText(new Uint8Array(await fixture('sample.pdf')))
  assert.equal(result.pageCount, 3)
  assert.match(result.text, /File Word Counter fixture/)
  assert.match(result.text, /The second page repeats the shape of the first\./)
  assert.match(result.text, /The third page closes the document\./)
  // Pages are separated by a line break, so paragraphs stay readable.
  assert.equal(result.text.split('\n').length, 7)
})

test('a PDF with no text layer is an error, not zero words', async () => {
  await assert.rejects(extractPdfText(new Uint8Array(await fixture('scanned.pdf'))), {
    code: 'invalid-input',
    message: PDF_NO_TEXT_MESSAGE,
  })
})

test('a damaged or empty PDF is reported as unreadable', async () => {
  await assert.rejects(extractPdfText(new Uint8Array(0)), { code: 'invalid-input', message: PDF_UNREADABLE_MESSAGE })
  await assert.rejects(extractPdfText(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])), {
    code: 'invalid-input',
    message: PDF_UNREADABLE_MESSAGE,
  })
  await assert.rejects(extractPdfText(new TextEncoder().encode('%PDF-1.7\ntrailer\n<<>>\n%%EOF')), {
    code: 'invalid-input',
    message: PDF_UNREADABLE_MESSAGE,
  })
})

test('an already aborted signal cancels the extraction', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    extractPdfText(new Uint8Array(await fixture('sample.pdf')), controller.signal),
    { code: 'cancelled' },
  )
})
