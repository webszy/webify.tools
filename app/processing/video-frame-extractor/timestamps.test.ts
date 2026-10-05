import assert from 'node:assert/strict'
import test from 'node:test'
import { ProcessingError } from '../errors'
import { formatTimestamp, frameFilename, generateFrameTimestamps } from './timestamps'

const invalid = (error: unknown) => error instanceof ProcessingError && error.code === 'invalid-input'

test('interval timestamps start at zero and exclude the exact endpoint', () => {
  assert.deepEqual(generateFrameTimestamps(2, { mode: 'interval', intervalSeconds: 0.5 }), [0, 0.5, 1, 1.5])
  assert.deepEqual(generateFrameTimestamps(0.03, { mode: 'interval', intervalSeconds: 0.1 }), [0])
  assert.deepEqual(generateFrameTimestamps(0.25, { mode: 'interval', intervalSeconds: 0.1 }), [0, 0.1, 0.2])
})

test('count evenly spans the video, with one frame at the midpoint', () => {
  assert.deepEqual(generateFrameTimestamps(8, { mode: 'count', frameCount: 1 }), [4])
  assert.deepEqual(generateFrameTimestamps(2.001, { mode: 'count', frameCount: 3 }), [0, 1, 2])
  for (const duration of [0.000001, 0.1, 1, 10, 3600]) {
    const timestamps = generateFrameTimestamps(duration, { mode: 'count', frameCount: 100 })
    assert.equal(timestamps.length, 100)
    for (const [index, timestamp] of timestamps.entries()) {
      assert.ok(timestamp >= 0 && timestamp < duration)
      if (index) assert.ok(timestamp > timestamps[index - 1]!)
    }
  }
})

test('limits reject invalid values before generating large allocations', () => {
  for (const duration of [NaN, Infinity, -Infinity, 0, -1]) {
    assert.throws(() => generateFrameTimestamps(duration, { mode: 'count', frameCount: 1 }), invalid)
  }
  for (const frameCount of [NaN, Infinity, -1, 0, 1.5, 101, 1e9]) {
    assert.throws(() => generateFrameTimestamps(20, { mode: 'count', frameCount }), invalid)
  }
  for (const intervalSeconds of [NaN, Infinity, -1, 0, 0.099]) {
    assert.throws(() => generateFrameTimestamps(20, { mode: 'interval', intervalSeconds }), invalid)
  }
  assert.equal(generateFrameTimestamps(10, { mode: 'interval', intervalSeconds: 0.1 }).length, 100)
  assert.throws(() => generateFrameTimestamps(10.1, { mode: 'interval', intervalSeconds: 0.1 }), /more than 100 frames/)
  assert.throws(() => generateFrameTimestamps(1e100, { mode: 'interval', intervalSeconds: 0.1 }), invalid)
})

test('interval multiplication stays ordered and before duration across fractional settings', () => {
  for (const duration of [0.01, 0.3, 1.00001, 9.999, 60]) {
    for (const intervalSeconds of [0.7, 1.1, 3, 60]) {
      const values = generateFrameTimestamps(duration, { mode: 'interval', intervalSeconds })
      assert.ok(values.length <= 100)
      values.forEach((value, index) => {
        assert.ok(value < duration)
        if (index) assert.ok(value > values[index - 1]!)
      })
    }
  }
})

test('timestamp formatting carries milliseconds into seconds/minutes/hours', () => {
  assert.equal(formatTimestamp(0), '00:00.000')
  assert.equal(formatTimestamp(12.5), '00:12.500')
  assert.equal(formatTimestamp(64.25), '01:04.250')
  assert.equal(formatTimestamp(4354.5), '01:12:34.500')
  assert.equal(formatTimestamp(59.9996), '01:00.000')
  assert.equal(formatTimestamp(3599.9996), '01:00:00.000')
  assert.equal(formatTimestamp(NaN), '00:00.000')
  assert.equal(formatTimestamp(-1), '00:00.000')
})

test('download names are sortable, filesystem safe and preserve time precision', () => {
  assert.equal(frameFilename(0, 0), 'frame-001-00m00s000.jpg')
  assert.equal(frameFilename(1, 1.25), 'frame-002-00m01s250.jpg')
  assert.equal(frameFilename(99, 4354.5), 'frame-100-01h12m34s500.jpg')
})
