import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import test from 'node:test'
import { ProcessingError } from '../errors'
import { seekVideoFrame } from './seek'

/** Minimal media element: real events, fake decoding. */
class VideoEvents extends EventTarget {
  duration = 2
  readyState = 2
  seeking = false
  error: object | null = null
  presentedCallbacks = 0
  cancelledCallbacks = 0
  private time = 0
  private callbacks: (() => void)[] = []
  constructor(private readonly supportsPresentedFrame = false) { super() }
  get currentTime() { return this.time }
  set currentTime(value: number) { this.time = value; this.seeking = true }
  presentFrame() { for (const callback of this.callbacks.splice(0)) callback() }
  asVideo() {
    const video = this as unknown as HTMLVideoElement
    if (this.supportsPresentedFrame) {
      // Own properties shadow the prototype, so keep the bodies inline.
      Object.assign(video, {
        requestVideoFrameCallback: (callback: () => void) => {
          this.presentedCallbacks += 1
          this.callbacks.push(callback)
          return this.callbacks.length
        },
        cancelVideoFrameCallback: () => { this.cancelledCallbacks += 1 },
      })
    }
    return video
  }

  finishSeek() { this.seeking = false; this.dispatchEvent(new Event('seeked')) }
}

function assertClean(video: VideoEvents, signal: AbortSignal) {
  for (const type of ['seeked', 'loadeddata', 'canplay', 'error']) assert.equal(getEventListeners(video, type).length, 0)
  assert.equal(getEventListeners(signal, 'abort').length, 0)
}

test('a seek without presented-frame confirmation reports nothing extra', async () => {
  const video = new VideoEvents()
  const controller = new AbortController()
  const pending = seekVideoFrame(video.asVideo(), 1, { signal: controller.signal })
  video.finishSeek()
  assert.deepEqual(await pending, { presented: undefined })
  assert.equal(video.presentedCallbacks, 0)
  assertClean(video, controller.signal)
})

test('a presented-frame callback confirms the new frame', async () => {
  const video = new VideoEvents(true)
  const controller = new AbortController()
  const pending = seekVideoFrame(video.asVideo(), 1, { signal: controller.signal, waitForPresentedFrame: true })
  video.finishSeek()
  // Let the seek continuation register its callback before presenting a frame.
  await Promise.resolve()
  video.presentFrame()
  assert.deepEqual(await pending, { presented: true })
  assert.equal(video.presentedCallbacks, 1)
  assertClean(video, controller.signal)
})

test('a browser that never presents a frame falls back after a bounded wait', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const video = new VideoEvents(true)
  const controller = new AbortController()
  const pending = seekVideoFrame(video.asVideo(), 1, { signal: controller.signal, waitForPresentedFrame: true })
  video.finishSeek()
  await Promise.resolve()
  t.mock.timers.tick(1200)
  // Reporting `false` lets the caller stop asking on this browser.
  assert.deepEqual(await pending, { presented: false })
  assert.equal(video.cancelledCallbacks, 1)
  assertClean(video, controller.signal)
})

test('a seek that never settles times out instead of hanging', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const video = new VideoEvents()
  const controller = new AbortController()
  const pending = seekVideoFrame(video.asVideo(), 1, { signal: controller.signal })
  t.mock.timers.tick(15000)
  await assert.rejects(pending, /Unable to read a frame/)
  assertClean(video, controller.signal)
})

test('cancelling during the presented-frame wait rejects and unregisters the callback', async () => {
  const video = new VideoEvents(true)
  const controller = new AbortController()
  const pending = seekVideoFrame(video.asVideo(), 1, { signal: controller.signal, waitForPresentedFrame: true })
  video.finishSeek()
  await Promise.resolve()
  controller.abort()
  await assert.rejects(pending, (error: unknown) => error instanceof ProcessingError && error.code === 'cancelled')
  assert.equal(video.cancelledCallbacks, 1)
  assertClean(video, controller.signal)
})

test('seeking to the current position does not depend on another seeked event', async () => {
  const video = new VideoEvents()
  const controller = new AbortController()
  await seekVideoFrame(video.asVideo(), 0, { signal: controller.signal })
  assert.equal(video.currentTime, 0)
  assertClean(video, controller.signal)
})
