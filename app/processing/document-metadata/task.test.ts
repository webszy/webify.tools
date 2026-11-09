import assert from 'node:assert/strict'
import test from 'node:test'
import type { WorkerRequest, WorkerResponse } from '../worker-protocol'
import { DocumentMetadataTask, type MetadataJob } from './task'
import { METADATA_LIMITS, type InspectionResult } from './types'

class TestWorker extends EventTarget {
  static instances: TestWorker[] = []
  requests: Array<WorkerRequest<MetadataJob>> = []
  terminated = 0
  constructor() {
    super()
    TestWorker.instances.push(this)
  }

  postMessage(request: WorkerRequest<MetadataJob>): void { this.requests.push(request) }
  terminate(): void { this.terminated++ }
  respond(response: WorkerResponse<InspectionResult>): void {
    this.dispatchEvent(new MessageEvent('message', { data: response }))
  }
}

function setup(context: test.TestContext) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'Worker')
  Object.defineProperty(globalThis, 'Worker', { configurable: true, writable: true, value: TestWorker })
  TestWorker.instances = []
  const task = new DocumentMetadataTask()
  const job: MetadataJob = { kind: 'inspect', file: new File(['%PDF-1.7'], 'private.pdf') }
  context.after(() => {
    task.dispose()
    if (previous) Object.defineProperty(globalThis, 'Worker', previous)
    else Reflect.deleteProperty(globalThis, 'Worker')
  })
  return { task, job }
}

test('successful jobs release the Worker and support consecutive formats', async (context) => {
  const { task, job } = setup(context)
  for (const format of ['pdf', 'docx', 'xlsx', 'pptx'] as const) {
    const operation = task.run({ ...job, file: new File(['test'], `private.${format}`) })
    const worker = TestWorker.instances.at(-1)!
    const request = worker.requests[0]!
    const result: InspectionResult = { format, metadata: [], warnings: ['scope'] }
    worker.respond({ type: 'result', jobId: request.jobId, result })
    assert.deepEqual(await operation, result)
    assert.equal(worker.terminated, 1)
  }
})

test('cancel terminates synchronous parsers, rejects with a public code and ignores late results', async (context) => {
  const { task, job } = setup(context)
  const controller = new AbortController()
  const operation = task.run(job, { signal: controller.signal })
  const rejection = assert.rejects(operation, { message: 'cancelled' })
  const worker = TestWorker.instances[0]!
  controller.abort()
  worker.respond({ type: 'result', jobId: worker.requests[0]!.jobId, result: { format: 'pdf', metadata: [], warnings: [] } })
  await rejection
  assert.equal(worker.terminated, 1)
})

test('replacing a pending operation terminates the old Worker and preserves the latest response', async (context) => {
  const { task, job } = setup(context)
  const first = task.run(job)
  const rejected = assert.rejects(first)
  const previous = TestWorker.instances[0]!
  const second = task.run({ ...job, file: new File(['test'], 'latest.docx') })
  const current = TestWorker.instances[1]!
  previous.respond({ type: 'result', jobId: previous.requests[0]!.jobId, result: { format: 'pdf', metadata: [], warnings: [] } })
  current.respond({ type: 'result', jobId: current.requests[0]!.jobId, result: { format: 'docx', metadata: [], warnings: ['scope'] } })
  await rejected
  assert.equal((await second).format, 'docx')
  assert.equal(previous.terminated, 1)
  assert.equal(current.terminated, 1)
})

test('timeout and Worker errors terminate work and allow retry', async (context) => {
  const { task, job } = setup(context)
  context.mock.timers.enable({ apis: ['setTimeout'] })
  const operation = task.run(job)
  const rejected = assert.rejects(operation, { message: 'timeout' })
  context.mock.timers.tick(METADATA_LIMITS.taskMilliseconds)
  await rejected
  assert.equal(TestWorker.instances[0]!.terminated, 1)
  const retry = task.run(job)
  const retryRejected = assert.rejects(retry, { message: 'unsafeXml' })
  const worker = TestWorker.instances[1]!
  worker.respond({ type: 'error', jobId: worker.requests[0]!.jobId, error: { code: 'processing-failed', message: 'unsafeXml' } })
  await retryRejected
  assert.equal(worker.terminated, 1)
})
