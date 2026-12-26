import assert from 'node:assert/strict'
import test from 'node:test'
import { assertSource, fastArgs, preciseArgs, trimmedFilename } from './commands'
import { preciseTrimOutput, trimSourceLimits } from './constraints'
import { inspectTrimSource, trimVideo, validTrimOutput } from './processor'
import { fixedWindow, formatTime, MAX_TIME_MS, moveWindow, parseTime, previewPosition, retainedSegments, segmentsDuration, validRange } from './range'
import type { TrimEngine, TrimSource } from './types'

const source: TrimSource = {
  container: 'mp4', formatName: 'mov,mp4', duration: 12, durationMs: 12000, videoStreamIndex: 0,
  videoCount: 1, codec: 'h264', width: 320, height: 180, audioCount: 1, audioCodecs: ['aac'],
  subtitleCount: 0, dataCount: 0, videoStart: 0, formatStart: 0, audioStreamIndex: 1, frameRate: 24,
}

test('millisecond timecodes round-trip without floating point drift; invalid and oversized times are rejected', () => {
  for (const ms of [0, 1, 999, 1000, 59999, 60000, 3599999, 3600000, 42523456, MAX_TIME_MS]) assert.equal(parseTime(formatTime(ms)), ms)
  for (const value of ['00:00:60.000', '00:60:00.000', '100:00:00.000', '00:00:00.0001', 'NaN', '-00:00:01.000', '00:00:01', '1e999']) assert.equal(parseTime(value), undefined)
  assert.equal(formatTime(59999.999), '00:01:00.000')
})

test('free/fixed keep/remove share retained segments and reject empty or invalid output', () => {
  const selection = { start: 2000, end: 5000 }
  assert.deepEqual(retainedSegments(selection, 12000, 'keep'), [selection])
  assert.deepEqual(retainedSegments(selection, 12000, 'remove'), [{ start: 0, end: 2000 }, { start: 5000, end: 12000 }])
  assert.equal(segmentsDuration(retainedSegments(selection, 12000, 'remove')), 9000)
  assert.deepEqual(retainedSegments({ start: 0, end: 5000 }, 12000, 'remove'), [{ start: 5000, end: 12000 }])
  assert.deepEqual(retainedSegments({ start: 5000, end: 12000 }, 12000, 'remove'), [{ start: 0, end: 5000 }])
  assert.deepEqual(retainedSegments({ start: 0, end: 12000 }, 12000, 'remove'), [])
  for (const range of [{ start: -1, end: 1 }, { start: 0, end: 12001 }, { start: 3, end: 3 }, { start: 2.2, end: 4 }, { start: 0, end: Infinity }]) assert.equal(validRange(range, 12000), false)
})

test('fixed and translated windows retain exact length at both boundaries', () => {
  assert.equal(fixedWindow(0, 15000, 12000), undefined)
  assert.equal(fixedWindow(0, 0, 12000), undefined)
  assert.deepEqual(fixedWindow(11000, 5000, 12000), { start: 7000, end: 12000 })
  for (const length of [1, 123, 5000, 12000]) {
    for (let start = -3000; start < 18000; start += 137) {
      const moved = moveWindow({ start: 0, end: length }, start, 12000)
      assert.equal(moved.end - moved.start, length)
      assert.ok(validRange(moved, 12000))
    }
  }
})

test('preview skips removed content, including one-sided deletion, and stops at the exported end', () => {
  const segments = [{ start: 0, end: 2000 }, { start: 5000, end: 12000 }]
  assert.deepEqual(previewPosition(1999, segments), { stop: false })
  assert.deepEqual(previewPosition(2000, segments), { seek: 5000, stop: false })
  assert.deepEqual(previewPosition(12000, segments), { stop: true })
  assert.deepEqual(previewPosition(0, [{ start: 5000, end: 12000 }]), { seek: 5000, stop: false })
})

test('source validation enforces the shared pixel, frame-rate and per-container codec limits', () => {
  const { maxPixels, minFps, maxFps, videoCodecs, audioCodecs } = trimSourceLimits
  const boundary = { ...source, width: 3840, height: 2160, frameRate: maxFps }
  assert.equal(boundary.width * boundary.height, maxPixels)
  assertSource(boundary)
  assertSource({ ...source, frameRate: minFps })
  for (const container of ['mp4', 'webm'] as const) {
    for (const codec of videoCodecs[container]) assertSource({ ...source, container, codec })
  }
  for (const codec of audioCodecs) assertSource({ ...source, audioCodecs: [codec] })
  for (const invalid of [
    { width: boundary.width + 1 }, { frameRate: minFps - 0.1 }, { frameRate: maxFps + 0.1 },
    { codec: 'vp9' }, { container: 'webm' as const }, { audioCount: 2, audioCodecs: ['aac', 'flac'] },
  ]) assert.throws(() => assertSource({ ...boundary, ...invalid }), /unsupported/)
})

test('precise removal resets a common clock and concatenates video/audio; silent and one-sided inputs work', () => {
  const options = { range: { start: 2000, end: 5000 }, action: 'remove' as const, mode: 'precise' as const }
  const args = preciseArgs(source, options)
  const filter = args[args.indexOf('-filter_complex') + 1]!
  assert.match(filter, /\[v0\]\[v1\]concat=n=2:v=1:a=0/)
  assert.match(filter, /\[a0\]\[a1\]concat=n=2:v=0:a=1/)
  assert.match(filter, /aresample=48000:async=1:first_pts=0/)
  assert.match(filter, /atrim=start=5\.000:end=12\.000/)
  const silent = { ...source, audioCount: 0, audioStreamIndex: undefined, audioCodecs: [] }
  assert.match(preciseArgs(silent, options).join(' '), /concat=n=2:v=1:a=0/)
  const oneSided = preciseArgs(source, { ...options, range: { start: 0, end: 5000 } })
  assert.doesNotMatch(oneSided.join(' '), /concat=/)
  assert.match(args.join(' '), /-protocol_whitelist file,pipe/)
  assert.match(args.join(' '), /-c:v libx264/)
  assert.equal(args.at(-1), 'output.mp4')
  assert.match(preciseArgs({ ...source, frameRate: 1 }, options).join(' '), /fps=fps=30\.000000/)
})

test('export rejects nonfinite numeric input, stream injection, fast removal, and whole-video removal', () => {
  const options = { range: { start: 1000, end: 4000 }, action: 'keep' as const, mode: 'fast' as const }
  assert.match(fastArgs(source, options, 0).join(' '), /-c copy/)
  const copied = fastArgs(source, options, 0)
  assert.ok(copied.indexOf('-ss') < copied.indexOf('-i'), 'input seek keeps a keyframe with a negative decode timestamp')
  assert.throws(() => fastArgs(source, options, 2000), /fast-boundary/)
  assert.throws(() => preciseArgs(source, { ...options, action: 'remove' }), /range/)
  assert.throws(() => preciseArgs(source, { ...options, mode: 'precise', action: 'remove', range: { start: 0, end: 12000 } }), /empty-output/)
  assert.throws(() => preciseArgs({ ...source, videoStreamIndex: NaN }, { ...options, mode: 'precise' }))
  assert.throws(() => preciseArgs(source, { ...options, range: { start: Infinity, end: 2000 } }))
  assert.doesNotMatch(trimmedFilename('../../<script>$(bad)\u202efile.mp4', 'mp4'), /[<>$\u202e/\\]/)
})

test('output verification checks real duration, container, tracks, codecs and resolution', () => {
  const options = { range: { start: 1000, end: 4000 }, action: 'keep' as const, mode: 'precise' as const }
  const output = { ...source, duration: 3, durationMs: 3000 }
  assert.ok(validTrimOutput(source, output, options, 3000))
  const limit = output.durationMs + preciseTrimOutput.durationToleranceMs
  assert.ok(validTrimOutput(source, { ...output, durationMs: limit }, options, 3000))
  assert.equal(validTrimOutput(source, { ...output, durationMs: limit + 1 }, options, 3000), false)
  for (const invalid of [{ durationMs: 4000 }, { audioCount: 0 }, { codec: 'mpeg4' }, { width: 200 }, { subtitleCount: 1 }]) assert.equal(validTrimOutput(source, { ...output, ...invalid }, options, 3000), false)
  assert.ok(validTrimOutput({ ...source, rotation: 90 }, { ...output, width: 180, height: 320, rotation: 0 }, options, 3000))
  assert.equal(validTrimOutput(source, { ...output, videoStart: 2 }, options, 3000), false, 'reject a leading timestamp gap')
})

function fakeEngine(callback: () => void = () => {}): { engine: TrimEngine, deleted: string[] } {
  const deleted: string[] = []
  return { deleted, engine: {
    loaded: true, load: async () => {}, writeFile: async () => { callback() },
    readFile: async () => new Uint8Array(), readText: async () => '{}', deleteFile: async path => { deleted.push(path) },
    exec: async () => 2, ffprobe: async () => 2, listDir: async () => [], terminate() {},
  } }
}
test('failed and cancelled exports clean their virtual files without publishing partial results', async () => {
  const { engine, deleted } = fakeEngine()
  const options = { range: { start: 0, end: 4000 }, action: 'keep' as const, mode: 'precise' as const }
  await assert.rejects(trimVideo(new File(['x'], 'input.mp4'), source, options, engine, {}), /processing/)
  assert.ok(deleted.includes('input.mp4') && deleted.includes('output.mp4'))
  const controller = new AbortController()
  const cancelled = fakeEngine(() => controller.abort())
  await assert.rejects(trimVideo(new File(['x'], 'input.mp4'), source, options, cancelled.engine, { signal: controller.signal }), /cancelled/)
  assert.ok(cancelled.deleted.includes('input.mp4'))
  await assert.rejects(inspectTrimSource(new File(['not media'], 'fake.mp4'), engine, {}), /unsupported/)
})
