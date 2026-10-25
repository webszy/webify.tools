import assert from 'node:assert/strict'
import test from 'node:test'
import { ProcessingError } from '../errors'
import { calculateSampleTimes, formatSheetTimestamp, lastFrameTime, MAX_SAMPLE_COUNT } from './sampling'

const FRAME_COUNTS = [4, 9, 16, 25] as const

test('sample times are the midpoints of equal slices', () => {
  assert.deepEqual(calculateSampleTimes(60, 4), [7.5, 22.5, 37.5, 52.5])
  assert.deepEqual(calculateSampleTimes(60, 9), [10 / 3, 10, 50 / 3, 70 / 3, 30, 110 / 3, 130 / 3, 50, 170 / 3])
  // One frame lands in the middle of the clip, never on the first or last frame.
  assert.deepEqual(calculateSampleTimes(10, 1), [5])
})

test('every supported frame count produces that many ascending, in-range times', () => {
  for (const duration of [1, 2.5, 60, 3600, 7265.4]) {
    for (const frameCount of FRAME_COUNTS) {
      const times = calculateSampleTimes(duration, frameCount)
      assert.equal(times.length, frameCount, `${duration}s/${frameCount}`)
      for (const [index, time] of times.entries()) {
        assert.ok(Number.isFinite(time), `${duration}s/${frameCount} time ${index} is finite`)
        assert.ok(time >= 0, `${duration}s/${frameCount} time ${index} is not negative`)
        assert.ok(time < duration, `${duration}s/${frameCount} time ${index} is before the end`)
        if (index > 0) assert.ok(time > times[index - 1]!, `${duration}s/${frameCount} time ${index} ascends`)
      }
    }
  }
})

test('an hour-long video still gets evenly spaced samples', () => {
  const times = calculateSampleTimes(3600, 9)
  assert.equal(times.length, 9)
  assert.equal(times[0], 200)
  assert.equal(times[4], 1800)
  assert.ok(times[8]! < 3600)
})

test('very short videos stay inside the clip and may repeat the only frame', () => {
  const times = calculateSampleTimes(0.05, 25)
  assert.equal(times.length, 25)
  assert.ok(times.every(time => time >= 0 && time < 0.05))
  // Duplicates are honest: a 50 ms clip cannot contain 25 distinct frames.
  assert.ok(new Set(times).size <= 25)
})

test('sampling is deterministic', () => {
  assert.deepEqual(calculateSampleTimes(123.456, 16), calculateSampleTimes(123.456, 16))
  assert.deepEqual(calculateSampleTimes(0.4, 25), calculateSampleTimes(0.4, 25))
})

test('invalid durations and frame counts are rejected instead of producing NaN', () => {
  for (const duration of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.throws(() => calculateSampleTimes(duration, 9), (error: unknown) => error instanceof ProcessingError && error.code === 'invalid-input')
  }
  for (const frameCount of [0, -1, 2.5, MAX_SAMPLE_COUNT + 1, Number.NaN]) {
    assert.throws(() => calculateSampleTimes(60, frameCount), (error: unknown) => error instanceof ProcessingError && error.code === 'invalid-input')
  }
})

test('last frame time stays inside the clip', () => {
  assert.equal(lastFrameTime(0), 0)
  assert.ok(lastFrameTime(2) < 2)
  assert.ok(lastFrameTime(0.05) >= 0)
})

test('timestamps always use HH:MM:SS', () => {
  assert.equal(formatSheetTimestamp(0), '00:00:00')
  assert.equal(formatSheetTimestamp(5), '00:00:05')
  assert.equal(formatSheetTimestamp(7.9), '00:00:07')
  assert.equal(formatSheetTimestamp(90), '00:01:30')
  assert.equal(formatSheetTimestamp(4365), '01:12:45')
  assert.equal(formatSheetTimestamp(36000), '10:00:00')
  assert.equal(formatSheetTimestamp(-4), '00:00:00')
  assert.equal(formatSheetTimestamp(Number.NaN), '00:00:00')
})
