import assert from 'node:assert/strict'
import test from 'node:test'
import { FILE_TEXT_ACCEPT, detectFileFormat, fileExtension } from './detect'
import { FILE_TEXT_FORMATS } from './types'

test('reads the extension, not the MIME type', () => {
  assert.equal(detectFileFormat('report.pdf'), 'pdf')
  assert.equal(detectFileFormat('notes.doc'), 'doc')
  assert.equal(detectFileFormat('notes.docx'), 'docx')
  assert.equal(detectFileFormat('notes.txt'), 'txt')
  assert.equal(detectFileFormat('notes.md'), 'md')
})

test('a .docx is never routed to the legacy .doc parser', () => {
  assert.equal(detectFileFormat('contract.docx', 'application/msword'), 'docx')
  assert.equal(detectFileFormat('contract.doc', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), 'doc')
})

test('matches the extension case-insensitively', () => {
  assert.equal(detectFileFormat('A.DOCX'), 'docx')
  assert.equal(detectFileFormat('Report.PdF'), 'pdf')
  assert.equal(detectFileFormat('NOTES.MD'), 'md')
})

test('handles paths and multi-dot names', () => {
  assert.equal(detectFileFormat('/tmp/a.b/report.pdf'), 'pdf')
  assert.equal(detectFileFormat('C:\\Users\\me\\report.docx'), 'docx')
  assert.equal(detectFileFormat('archive.tar.md'), 'md')
  assert.equal(fileExtension('archive.tar.md'), 'md')
  assert.equal(fileExtension('/tmp/a.b/report.pdf'), 'pdf')
})

test('rejects unsupported and extensionless names', () => {
  for (const name of ['notes.markdown', 'photo.png', 'sheet.xlsx', 'archive.zip', 'README', '.txt', 'trailing.']) {
    assert.equal(detectFileFormat(name), null, name)
  }
})

test('falls back to the MIME type only when the name has no usable extension', () => {
  assert.equal(detectFileFormat('download', 'application/pdf'), 'pdf')
  assert.equal(detectFileFormat('download', 'text/plain'), 'txt')
  assert.equal(detectFileFormat('download', 'text/markdown'), 'md')
  assert.equal(detectFileFormat('download', 'TEXT/X-MARKDOWN'), 'md')
  assert.equal(detectFileFormat('download', 'application/octet-stream'), null)
  // The extension still wins when both are present.
  assert.equal(detectFileFormat('notes.txt', 'application/pdf'), 'txt')
})

test('the picker accepts exactly the supported formats', () => {
  assert.equal(FILE_TEXT_ACCEPT, '.pdf,.doc,.docx,.txt,.md')
  assert.deepEqual(
    FILE_TEXT_ACCEPT.split(',').map(value => value.slice(1)),
    [...FILE_TEXT_FORMATS],
  )
})
