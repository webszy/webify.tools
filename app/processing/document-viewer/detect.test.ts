import assert from 'node:assert/strict'
import test from 'node:test'
import { ProcessingError } from '../errors'
import {
  VIEWER_ACCEPT,
  detectViewerFormat,
  fileExtension,
  formatFromExtension,
  formatFromMime,
  signatureFormat,
} from './detect'

/**
 * Format detection is a security boundary, not a convenience.
 *
 * Every test here is about the same rule: the declared type and the actual bytes
 * must agree, and every disagreement fails closed. A file is never handed to a
 * renderer on the strength of its name alone.
 */

const ZIP = [0x50, 0x4b, 0x03, 0x04]
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

/** Concatenate byte groups and ASCII strings into one buffer. */
function bytes(...parts: Array<number[] | string>): Uint8Array {
  const out: number[] = []
  for (const part of parts) {
    if (typeof part === 'string') out.push(...[...part].map(character => character.charCodeAt(0)))
    else out.push(...part)
  }
  return new Uint8Array(out)
}

const PDF = bytes('%PDF-1.7\n', '%\xe2\xe3\xcf\xd3\n')
const OLE = bytes([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
const DOCX = bytes(ZIP, '\u0000\u0000word/document.xml', 'PK\u0001\u0002')
const XLSX = bytes(ZIP, '\u0000\u0000xl/workbook.xml', 'PK\u0001\u0002')
const PLAIN = bytes('hello, world\n')

test('classifies bytes by signature, never by name', () => {
  assert.equal(signatureFormat(PDF), 'pdf')
  assert.equal(signatureFormat(OLE), 'doc')
  assert.equal(signatureFormat(DOCX), 'docx')
  assert.equal(signatureFormat(XLSX), 'zip')
  assert.equal(signatureFormat(PLAIN), 'text')
  // An empty archive has no document in it and is not a container to route on.
  assert.equal(signatureFormat(bytes([0x50, 0x4b, 0x05, 0x06])), 'zip')
})

test('tolerates a PDF header inside the first kilobyte, and not beyond it', () => {
  assert.equal(signatureFormat(bytes([0x00, 0x0a], '%PDF-1.4')), 'pdf')
  assert.equal(signatureFormat(bytes(new Array(2000).fill(0x20), '%PDF-1.4')), 'text')
})

test('reads the extension case-insensitively and ignores the directory', () => {
  assert.equal(fileExtension('/tmp/a.b/report.PDF'), 'pdf')
  assert.equal(fileExtension('C:\\Users\\me\\Notes.Docx'), 'docx')
  assert.equal(fileExtension('archive.tar.md'), 'md')
  for (const name of ['README', '.txt', 'trailing.', 'noextension']) {
    assert.equal(fileExtension(name), '', name)
  }
})

test('maps extensions and MIME types to formats', () => {
  assert.equal(formatFromExtension('a.pdf'), 'pdf')
  assert.equal(formatFromExtension('a.markdown'), null)
  assert.equal(formatFromExtension('a.xlsx'), null)
  assert.equal(formatFromMime('TEXT/PLAIN'), 'txt')
  assert.equal(formatFromMime('text/x-markdown'), 'md')
  assert.equal(formatFromMime('application/octet-stream'), null)
})

test('accepts a file whose name, MIME type and bytes agree', () => {
  assert.equal(detectViewerFormat(PDF, 'report.pdf', 'application/pdf'), 'pdf')
  assert.equal(detectViewerFormat(OLE, 'notes.doc', 'application/msword'), 'doc')
  assert.equal(
    detectViewerFormat(DOCX, 'notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    'docx',
  )
  assert.equal(detectViewerFormat(PLAIN, 'notes.txt', 'text/plain'), 'txt')
  assert.equal(detectViewerFormat(PLAIN, 'notes.md', 'text/markdown'), 'md')
})

test('refuses a file whose bytes contradict its extension', () => {
  // The classic hostile shape: something executable wearing a benign extension.
  const cases: Array<[Uint8Array, string]> = [
    [PDF, 'evil.txt'],
    [PDF, 'evil.md'],
    [OLE, 'evil.docx'],
    [DOCX, 'evil.doc'],
    [XLSX, 'evil.docx'],
    [PLAIN, 'evil.pdf'],
    [PLAIN, 'evil.doc'],
    [PLAIN, 'evil.docx'],
  ]
  for (const [payload, name] of cases) {
    assert.throws(
      () => detectViewerFormat(payload, name),
      (error: unknown) => error instanceof ProcessingError && error.code === 'unsupported-format',
      name,
    )
  }
})

test('refuses a non-WordprocessingML archive renamed to .docx', () => {
  // `.xlsx`, `.pptx` and plain ZIPs are all "a ZIP with the wrong extension".
  assert.throws(() => detectViewerFormat(XLSX, 'sheet.docx'), /do not match its extension/)
  assert.throws(() => detectViewerFormat(bytes(ZIP, 'mimetype'), 'bundle.docx'), /do not match its extension/)
  assert.throws(() => detectViewerFormat(bytes([0x50, 0x4b, 0x05, 0x06]), 'empty.docx'), /do not match its extension/)
})

test('refuses a binary MIME type that contradicts the declared format', () => {
  assert.throws(
    () => detectViewerFormat(PLAIN, 'notes.txt', 'application/pdf'),
    (error: unknown) => error instanceof ProcessingError && error.code === 'unsupported-format',
  )
  assert.throws(() => detectViewerFormat(PDF, 'report.pdf', 'application/msword'), ProcessingError)
})

test('routes on the signature alone only when nothing else claims a format', () => {
  assert.equal(detectViewerFormat(PDF, 'download'), 'pdf')
  assert.equal(detectViewerFormat(DOCX, 'download'), 'docx')
  // A text file with no name and no MIME is not evidence of anything.
  assert.throws(() => detectViewerFormat(PLAIN, 'download'), /Unsupported file type/)
  assert.throws(() => detectViewerFormat(PLAIN, 'download', 'application/octet-stream'), /Unsupported file type/)
})

test('fails closed on empty input', () => {
  assert.throws(
    () => detectViewerFormat(new Uint8Array(0), 'notes.txt'),
    (error: unknown) => error instanceof ProcessingError && error.code === 'invalid-input',
  )
})

test('the picker accepts exactly the previewable formats', () => {
  assert.equal(VIEWER_ACCEPT, '.pdf,.doc,.docx,.txt,.md')
})
