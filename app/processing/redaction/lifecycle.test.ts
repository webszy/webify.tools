import assert from 'node:assert/strict'
import test from 'node:test'
import { FileRedactionTask } from './file-task'
import { defaultRedactionOptions } from './types'

test('cancelled scan cleanup never terminates a newer file worker', async () => {
  class TestWorker extends EventTarget {
    static instances: TestWorker[] = []
    terminated = false
    request?: { jobId: string }
    constructor() { super(); TestWorker.instances.push(this) }
    postMessage(request: { jobId: string }) { this.request = request }
    terminate() { this.terminated = true }
    complete() {
      this.dispatchEvent(new MessageEvent('message', { data: { type: 'result', jobId: this.request!.jobId, result: { kind: 'file-scan', matches: [] } } }))
    }
  }
  const previous = globalThis.Worker
  Object.assign(globalThis, { Worker: TestWorker })
  const task = new FileRedactionTask()
  try {
    const file = new File(['fictional@example.com'], 'race.txt')
    const first = task.scan(file, defaultRedactionOptions())
    const rejected = assert.rejects(first)
    const second = task.scan(file, defaultRedactionOptions())
    const worker = TestWorker.instances[1]!
    await rejected
    assert.equal(TestWorker.instances[0]!.terminated, true)
    assert.equal(worker.terminated, false)
    worker.complete()
    assert.equal((await second).kind, 'file-scan')
    task.dispose()
    assert.equal(worker.terminated, true)
  }
  finally { task.dispose(); Object.assign(globalThis, { Worker: previous }) }
})
