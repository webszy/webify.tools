import assert from 'node:assert/strict'
import test from 'node:test'
import { jpegOrientation, retainJpegOrientation } from './jpeg'

test('preserve all eight display orientations using only a minimal orientation tag', async () => {
  // A JPEG container is sufficient for EXIF parsing; pixel decoding is covered in Chrome.
  const jpeg = new Uint8Array([255, 216, 255, 217])
  assert.equal(await jpegOrientation(jpeg), 1)
  for (let value = 2; value <= 8; value++) {
    const tagged = retainJpegOrientation(jpeg, value)
    assert.equal(await jpegOrientation(tagged), value)
    assert.equal(tagged.length, jpeg.length + 36)
    assert.deepEqual(tagged.subarray(-2), jpeg.subarray(-2))
  }
  assert.equal(retainJpegOrientation(jpeg, 1), jpeg)
  assert.equal(await jpegOrientation(new Uint8Array([1, 2, 3])), 1)
})
