import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import test from 'node:test'
import { ProcessingError } from '../errors'
import { seekVideo } from './video'

// Small event target for the wait boundary; actual decoding/encoding is browser-tested.
class VideoEvents extends EventTarget {
  duration = 2
  readyState = 2
  seeking = false
  error: object | null = null
  private time = 0
  get currentTime() { return this.time }
  set currentTime(value: number) { this.time = value; this.seeking = true }
  asVideo() { return this as unknown as HTMLVideoElement }
  finishSeek() { this.seeking = false; this.dispatchEvent(new Event('seeked')) }
}
const cancelled = (error: unknown) => error instanceof ProcessingError && error.code === 'cancelled'
function assertClean(video: VideoEvents, signal: AbortSignal) {
  for (const type of ['seeked', 'loadeddata', 'canplay', 'error']) assert.equal(getEventListeners(video, type).length, 0)
  assert.equal(getEventListeners(signal, 'abort').length, 0)
}

test('zero/already-current timestamp resolves without a seeked event', async () => {
  const video = new VideoEvents()
  const controller = new AbortController()
  await seekVideo(video.asVideo(), 0, controller.signal)
  assertClean(video, controller.signal)
})

test('zero timestamp waits for decoded data when metadata alone is ready', async () => {
  const video = new VideoEvents()
  video.readyState = 1
  const controller = new AbortController()
  let resolved = false
  const result = seekVideo(video.asVideo(), 0, controller.signal).then(() => { resolved = true })
  await Promise.resolve(); assert.equal(resolved, false)
  video.readyState = 2; video.dispatchEvent(new Event('loadeddata'))
  await result; assertClean(video, controller.signal)
})

test('seek clamps away from the endpoint and waits for seeked', async () => {
  const video = new VideoEvents()
  const controller = new AbortController()
  const result = seekVideo(video.asVideo(), 20, controller.signal)
  assert.equal(video.currentTime, 1.999)
  video.finishSeek(); await result; assertClean(video, controller.signal)
})

test('abort cancels pending seek, removes listeners and remains distinct from failure', async () => {
  const video = new VideoEvents()
  const controller = new AbortController()
  const result = seekVideo(video.asVideo(), 1, controller.signal)
  controller.abort('user cancel')
  await assert.rejects(result, cancelled)
  assertClean(video, controller.signal)
  await assert.rejects(seekVideo(video.asVideo(), 1, controller.signal), cancelled)
})

test('video error and bounded timeout cannot leave a hanging seek', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const video = new VideoEvents()
  const controller = new AbortController()
  const broken = seekVideo(video.asVideo(), 1, controller.signal)
  video.error = { code: 3 }; video.dispatchEvent(new Event('error'))
  await assert.rejects(broken, /isn’t supported/)
  assertClean(video, controller.signal)
  video.error = null
  const timeout = seekVideo(video.asVideo(), 0.5, controller.signal)
  t.mock.timers.tick(15000)
  await assert.rejects(timeout, /Unable to read a frame/)
  assertClean(video, controller.signal)
})
