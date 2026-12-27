import assert from 'node:assert/strict'
import test from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { encode } from 'fast-png'
import { inspectPng, pngSample, verifyPng } from './apng.mjs'

const animation = pngSample('apng').data
const poster = pngSample('poster').data

// Alter valid controls and recompute CRCs so each negative case reaches its
// intended structural or semantic check.
function rewrite(source, change) {
  const output = [source.subarray(0, 8)]
  const counts = {}
  for (let at = 8; at < source.length;) {
    const length = source.readUInt32BE(at)
    const type = source.toString('latin1', at + 4, at + 8)
    const index = counts[type] ?? 0
    counts[type] = index + 1
    const data = Buffer.from(source.subarray(at + 8, at + 8 + length))
    const payload = change(type, index, data) ?? data
    const chunk = Buffer.alloc(12 + payload.length)
    chunk.writeUInt32BE(payload.length)
    chunk.write(type, 4)
    chunk.set(payload, 8)
    chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4)
    output.push(chunk)
    at += length + 12
  }
  return Buffer.concat(output)
}

// Construct independent full-canvas SOURCE snapshots from known geometry,
// with no blend or disposal commands. Re-encoding subrectangles this way is
// valid when playback matches, even if no compressed stream is identical.
function flattened(order = [1, 2, 3]) {
  return rewrite(animation, (type, index, data) => {
    if (type === 'fcTL') {
      data.writeUInt32BE(32, 4)
      data.writeUInt32BE(24, 8)
      data.fill(0, 12, 20)
      data.fill(0, 24)
    }
    if (type !== 'fdAT') return
    const frame = order[index]
    const raw = Buffer.alloc(24 * 129)
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 32; x++) {
        let color = x < 24 ? [255, 0, 0, 255] : [0, 0, 0, 0]
        if (frame === 1 && y >= 4 && y < 16 && x >= 8 && x < 28) color = x < 24 ? [127, 0, 128, 255] : [0, 0, 255, 128]
        if (frame >= 2 && y >= 8 && y < 20 && x >= 12 && x < 24) color = frame === 2 ? [0, 255, 0, 255] : [0, 0, 0, 0]
        if (frame === 3 && y >= 14 && y < 22 && x >= 20 && x < 28) color = [255, 255, 0, 255]
        raw.set(color, 1 + y * 129 + x * 4)
      }
    }
    return Buffer.concat([data.subarray(0, 4), deflateSync(raw)])
  })
}

test('APNG compares full displayed frames, default membership and exact rational delays', () => {
  const alternate = rewrite(flattened(), (type, index, bytes) => {
    if (type !== 'fcTL') return
    bytes.writeUInt16BE([70, 125, 200, 300][index], 20)
    bytes.writeUInt16BE(1000, 22)
  })
  const info = verifyPng(animation, alternate)
  assert.equal(info.defaultInAnimation, true)
  assert.equal(info.plays, 3)
  assert.equal(info.comparedPixels, 32 * 24 * 4)
  assert.equal(inspectPng(poster).defaultInAnimation, false)
  assert.throws(() => verifyPng(animation, poster), /defaultInAnimation/)
  assert.throws(() => verifyPng(animation, flattened([1, 3, 2])), /composed RGBA frame 2/)
})

test('APNG rejects lost animation, changed poster, timing, loops, offsets, blend or disposal', () => {
  assert.throws(() => verifyPng(animation, pngSample('png').data), /animated/)
  const otherPoster = rewrite(poster, type => {
    if (type === 'IDAT') return deflateSync(Buffer.alloc(24 * 129))
  })
  assert.throws(() => verifyPng(poster, otherPoster), /default pixels/)
  const alter = (name, index, offset, value) => rewrite(animation, (type, i, bytes) => {
    if (type === name && index === i) bytes[offset] = value
  })
  assert.throws(() => verifyPng(animation, alter('acTL', 0, 7, 0)), /plays/)
  assert.throws(() => verifyPng(animation, alter('fcTL', 3, 21, 4)), /delay/)
  for (const [i, offset, value] of [[1, 15, 9], [1, 25, 0], [1, 24, 0], [2, 24, 0]]) {
    assert.throws(() => verifyPng(animation, alter('fcTL', i, offset, value)), /composed RGBA/)
  }
  assert.throws(() => inspectPng(alter('acTL', 0, 3, 3)), /frame count/)
  assert.throws(() => inspectPng(alter('acTL', 0, 0, 1)), /resource_limit/)
  assert.throws(() => inspectPng(alter('fdAT', 1, 3, 0)), /sequence/)
  assert.throws(() => inspectPng(alter('fcTL', 2, 15, 30)), /frame control/)
})

test('PNG rejects changed transparency, damaged CRC, excess inflated bytes and trailing streams', () => {
  const pixel = alpha => Buffer.from(encode({ width: 1, height: 1, data: Uint8Array.of(10, 20, 30, alpha), channels: 4 }))
  assert.throws(() => verifyPng(pixel(127), pixel(128)), /default pixels/)
  const bad = pixel(128)
  bad[bad.length - 1] ^= 1
  assert.throws(() => inspectPng(bad), /CRC/)
  for (const extra of [deflateSync(Buffer.alloc(6)), Buffer.concat([deflateSync(Buffer.alloc(5)), deflateSync(Buffer.alloc(5))])]) {
    assert.throws(() => inspectPng(rewrite(pixel(128), type => type === 'IDAT' ? extra : undefined)))
  }
})
