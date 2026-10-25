import assert from 'node:assert/strict'
import test from 'node:test'
import { thumbnailFilename } from './filename'

test('the video extension is replaced by the real output extension', () => {
  assert.equal(thumbnailFilename('holiday.mp4', 'png'), 'holiday-thumbnail.png')
  assert.equal(thumbnailFilename('holiday.webm', 'jpg'), 'holiday-thumbnail.jpg')
  assert.equal(thumbnailFilename('clip.final.v2.mp4', 'png'), 'clip.final.v2-thumbnail.png')
  assert.equal(thumbnailFilename('no-extension', 'jpg'), 'no-extension-thumbnail.jpg')
})

test('unsafe characters never reach the download attribute', () => {
  assert.equal(thumbnailFilename('a/b\\c:d*e?f"g<h>i|j.mp4', 'png'), 'a_b_c_d_e_f_g_h_i_j-thumbnail.png')
  assert.equal(thumbnailFilename('line\nbreak.mp4', 'png'), 'line_break-thumbnail.png')
  assert.equal(thumbnailFilename('   .mp4', 'png'), 'video-thumbnail.png')
  assert.equal(thumbnailFilename('', 'png'), 'video-thumbnail.png')
})

test('a very long name is bounded but keeps its extension', () => {
  const name = `${'x'.repeat(300)}.mp4`
  const result = thumbnailFilename(name, 'jpg')
  assert.ok(result.endsWith('-thumbnail.jpg'))
  assert.ok(result.length <= 80 + '-thumbnail.jpg'.length)
})
