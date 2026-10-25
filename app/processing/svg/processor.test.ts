import assert from 'node:assert/strict'
import test from 'node:test'
import { JSDOM } from 'jsdom'
import { ProcessingError } from '../errors'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { defaultSvgOptimizeOptions } from './measure'
import type { SvgWindow } from './optimize'
import { SvgOptimizeProcessor, type SvgOptimizeInput } from './processor'

class TestWorker extends EventTarget {
  terminated = false
  request?: WorkerRequest<SvgOptimizeInput>
  postMessage(request: WorkerRequest<SvgOptimizeInput>) { this.request = request }
  terminate() { this.terminated = true }
  reply(code: string) {
    assert.ok(this.request)
    this.dispatchEvent(new MessageEvent('message', { data: { type: 'result', jobId: this.request.jobId, result: code } satisfies WorkerResponse<string> }))
  }
}

const markup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>'
const input = { markup, options: defaultSvgOptimizeOptions }
const root = new JSDOM('').window as unknown as SvgWindow
const isCancelled = (cause: unknown) => cause instanceof ProcessingError && cause.code === 'cancelled'

test('constructing the SVG processor is SSR-safe and an aborted task creates no worker', async () => {
  let created = 0
  const processor = new SvgOptimizeProcessor(() => { created++; throw new Error('must not run') })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(processor.process(input, { signal: controller.signal }), isCancelled)
  assert.equal(created, 0)
})

test('cancellation terminates CPU work and a replacement task uses a fresh worker', async () => {
  const workers: TestWorker[] = []
  const processor = new SvgOptimizeProcessor(() => {
    const worker = new TestWorker()
    workers.push(worker)
    return worker as unknown as Worker
  }, () => root)
  const controller = new AbortController()
  const first = processor.process(input, { signal: controller.signal })
  const rejected = assert.rejects(first, isCancelled)
  controller.abort()
  await rejected
  assert.equal(workers[0]?.terminated, true)

  const next = processor.process(input)
  assert.equal(workers.length, 2)
  workers[0]!.reply('<svg/>') // A late reply cannot complete the replacement task.
  workers[1]!.reply(markup)
  assert.match(await next, /viewBox="0 0 10 10"/)
  processor.dispose()
  assert.equal(workers[1]?.terminated, true)
})

test('worker output is sanitized before export and disposal settles a pending task', async () => {
  const worker = new TestWorker()
  const processor = new SvgOptimizeProcessor(() => worker as unknown as Worker, () => root)
  const output = processor.process(input)
  worker.reply(String.raw`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>@\69mport "https://evil.test/a.css";</style><rect width="10" height="10"/></svg>`)
  assert.doesNotMatch(await output, /evil\.test/)
  const pending = processor.process(input)
  const rejected = assert.rejects(pending, isCancelled)
  processor.dispose()
  await rejected
  assert.equal(worker.terminated, true)
})
