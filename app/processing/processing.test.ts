import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import test from 'node:test'
import type { Processor, ProcessingProgress } from './types'
import type { WorkerRequest, WorkerResponse } from './worker-protocol'
import { ProcessingError, throwIfProcessingAborted } from './errors'
import { clampProgress } from './types'
import { WorkerClient } from './worker-client'
import { deserializeProcessingError, serializeProcessingError } from './worker-protocol'

// Test-only transport: no browser globals, real tool, or production Worker needed.
class TestWorker extends EventTarget {
  sent: WorkerRequest[] = []
  transfers: Transferable[][] = []
  terminated = 0
  failSend = false

  postMessage(message: WorkerRequest, transfer: Transferable[] = []): void {
    if (this.failSend) throw new Error('postMessage failed')
    this.sent.push(message)
    this.transfers.push(transfer)
  }

  terminate(): void { this.terminated++ }

  respond(response: WorkerResponse): void {
    this.dispatchEvent(new MessageEvent('message', { data: response }))
  }
}

function setup(t: test.TestContext) {
  const worker = new TestWorker()
  const client = new WorkerClient<string, number>(worker as unknown as Worker)
  t.after(() => client.dispose())
  return { worker, client }
}

function hasCode(code: ProcessingError['code']) {
  return (error: unknown) => error instanceof ProcessingError && error.code === code
}

test('Processor keeps typed input/output and optional context without a Worker', async () => {
  const processor: Processor<string, number> = {
    async process(input, context) {
      throwIfProcessingAborted(context?.signal)
      context?.onProgress?.({ value: clampProgress(1), stage: 'done' })
      return input.length
    },
  }
  const progress: ProcessingProgress[] = []
  const result: Promise<number> = processor.process('hello', { onProgress: p => progress.push(p) })
  assert.equal(await result, 5)
  assert.deepEqual(progress, [{ value: 1, stage: 'done' }])
  assert.equal(await processor.process('hi'), 2)
  const controller = new AbortController()
  controller.abort('reason')
  await assert.rejects(processor.process('hi', { signal: controller.signal }), hasCode('cancelled'))
})

test('progress clamps to 0–1, including non-finite numbers', () => {
  assert.deepEqual([-1, 0, 0.5, 1, 2, NaN, -Infinity, Infinity].map(clampProgress), [0, 0, 0.5, 1, 1, 0, 0, 1])
})

test('serialized errors retain code/message, omit cause, and opt into stack', () => {
  const error = new ProcessingError('invalid-input', 'Bad input', { cause: () => {} })
  const serialized = serializeProcessingError(error)
  assert.deepEqual(structuredClone(serialized), { code: 'invalid-input', message: 'Bad input' })
  const restored = deserializeProcessingError(serializeProcessingError(error, true))
  assert.ok(restored instanceof ProcessingError)
  assert.equal(restored.stack, error.stack)
  assert.equal(restored.code, 'invalid-input')
  assert.deepEqual(serializeProcessingError(new Error('Oops')), { code: 'unknown', message: 'Oops' })
  assert.equal(serializeProcessingError(null).code, 'unknown')
})

test('routes interleaved progress/results by job ID and forwards transfer lists', async (t) => {
  const { worker, client } = setup(t)
  const progress: ProcessingProgress[] = []
  const controller = new AbortController()
  const buffer = new ArrayBuffer(8)
  const first = client.run('first', { signal: controller.signal, onProgress: p => progress.push(p), transfer: [buffer] })
  const second = client.run('second')
  const a = worker.sent[0]!
  const b = worker.sent[1]!
  assert.notEqual(a.jobId, b.jobId)
  assert.deepEqual(a, { type: 'process', jobId: a.jobId, payload: 'first' })
  assert.equal(worker.transfers[0]![0], buffer)
  worker.respond({ type: 'progress', jobId: 'missing', progress: { value: 0.5 } })
  worker.respond({ type: 'progress', jobId: a.jobId, progress: { value: 2, stage: 'done', message: 'Ready' } })
  worker.respond({ type: 'result', jobId: b.jobId, result: 2 })
  worker.respond({ type: 'result', jobId: a.jobId, result: 1 })
  assert.deepEqual(await Promise.all([first, second]), [1, 2])
  assert.deepEqual(progress, [{ value: 1, stage: 'done', message: 'Ready' }])
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
  controller.abort()
  worker.respond({ type: 'progress', jobId: a.jobId, progress: { value: 0 } })
  assert.equal(progress.length, 1)
  assert.equal(worker.sent.length, 2)
})

test('Worker error response restores ProcessingError and cleans up the job', async (t) => {
  const { worker, client } = setup(t)
  const controller = new AbortController()
  const result = client.run('input', { signal: controller.signal })
  worker.respond({ type: 'error', jobId: worker.sent[0]!.jobId, error: { code: 'unsupported-format', message: 'Unsupported' } })
  await assert.rejects(result, error => hasCode('unsupported-format')(error) && (error as Error).message === 'Unsupported')
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
})

test('already-aborted signal sends no job and preserves the cancellation cause', async (t) => {
  const { worker, client } = setup(t)
  const controller = new AbortController()
  controller.abort('stopped')
  await assert.rejects(client.run('input', { signal: controller.signal }), error => hasCode('cancelled')(error) && (error as Error).cause === 'stopped')
  assert.equal(worker.sent.length, 0)
})

test('abort sends cancel, rejects immediately, and ignores late responses', async (t) => {
  const { worker, client } = setup(t)
  const controller = new AbortController()
  const progress: ProcessingProgress[] = []
  const result = client.run('input', { signal: controller.signal, onProgress: p => progress.push(p) })
  const other = client.run('other')
  const jobId = worker.sent[0]!.jobId
  controller.abort()
  assert.deepEqual(worker.sent[2], { type: 'cancel', jobId })
  await assert.rejects(result, hasCode('cancelled'))
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
  worker.respond({ type: 'progress', jobId, progress: { value: 1 } })
  worker.respond({ type: 'result', jobId, result: 99 })
  worker.respond({ type: 'error', jobId, error: { code: 'processing-failed', message: 'Late' } })
  assert.deepEqual(progress, [])
  worker.respond({ type: 'result', jobId: worker.sent[1]!.jobId, result: 2 })
  assert.equal(await other, 2)
  assert.equal(worker.terminated, 0)
})

test('failed cancel delivery still rejects with cancelled and removes listeners', async (t) => {
  const { worker, client } = setup(t)
  const controller = new AbortController()
  const result = client.run('input', { signal: controller.signal })
  worker.failSend = true
  controller.abort()
  await assert.rejects(result, hasCode('cancelled'))
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
})

test('postMessage failure rejects and cleans up; client can still accept another job', async (t) => {
  const { worker, client } = setup(t)
  const controller = new AbortController()
  worker.failSend = true
  await assert.rejects(client.run('input', { signal: controller.signal }), hasCode('worker-error'))
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
  worker.failSend = false
  const result = client.run('next')
  worker.respond({ type: 'result', jobId: worker.sent[0]!.jobId, result: 1 })
  assert.equal(await result, 1)
})

for (const eventType of ['dispose', 'error', 'messageerror']) {
  test(`${eventType} rejects all jobs, removes listeners and permanently closes client`, async (t) => {
    const { worker, client } = setup(t)
    const controllers = [new AbortController(), new AbortController()]
    const results = controllers.map(controller => client.run('input', { signal: controller.signal }))
    if (eventType === 'dispose') client.dispose()
    else worker.dispatchEvent(Object.assign(new Event(eventType), { message: 'Worker crashed' }))
    const code = eventType === 'dispose' ? 'cancelled' : 'worker-error'
    await Promise.all(results.map(result => assert.rejects(result, hasCode(code))))
    await assert.rejects(client.run('after close'), hasCode(code))
    client.dispose()
    assert.equal(worker.terminated, 1)
    assert.equal(worker.sent.length, 2)
    for (const controller of controllers) assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
    for (const type of ['message', 'error', 'messageerror']) assert.equal(getEventListeners(worker, type).length, 0)
  })
}
