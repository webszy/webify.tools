import assert from 'node:assert/strict'
import test from 'node:test'
import { contactSheetFilename } from './filename'

test('the download name keeps the original base and the real extension', () => {
  assert.equal(contactSheetFilename('holiday.mp4', 'png'), 'holiday-contact-sheet.png')
  assert.equal(contactSheetFilename('holiday.mp4', 'jpg'), 'holiday-contact-sheet.jpg')
  assert.equal(contactSheetFilename('clip.MP4', 'jpg'), 'clip-contact-sheet.jpg')
  assert.equal(contactSheetFilename('my.trip.2024.webm', 'png'), 'my.trip.2024-contact-sheet.png')
})

test('missing or unusable names fall back instead of producing a bare suffix', () => {
  assert.equal(contactSheetFilename('', 'png'), 'video-contact-sheet.png')
  assert.equal(contactSheetFilename('.mp4', 'png'), 'video-contact-sheet.png')
  assert.equal(contactSheetFilename('   .mp4', 'png'), 'video-contact-sheet.png')
})

test('path separators and control characters never reach the file name', () => {
  const nasty = contactSheetFilename('../../etc/passwd\u0000.mp4', 'png')
  assert.match(nasty, /-contact-sheet\.png$/)
  assert.ok(!nasty.includes('/'), nasty)
  assert.ok(!nasty.includes('\\'), nasty)
  assert.ok(!nasty.includes('\u0000'), 'control characters are replaced')
  assert.ok(!nasty.startsWith('.'), nasty)

  const windows = contactSheetFilename('C:\\clips\\a:b*c?.mp4', 'jpg')
  assert.ok(!/[<>:"/\\|?*]/.test(windows), windows)
})

test('very long names stay within a sane length', () => {
  const name = `${'a'.repeat(300)}.mp4`
  const result = contactSheetFilename(name, 'png')
  assert.equal(result.length, `${'a'.repeat(80)}-contact-sheet.png`.length)
  assert.ok(result.endsWith('-contact-sheet.png'))
})
