import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import test from 'node:test'
import { ProcessingError } from '../errors'
import { MergePdfProcessor } from '../merge-pdf/processor'
import type { MergeWorkerPayload } from '../merge-pdf/types'
import { SplitPdfProcessor } from '../split-pdf/processor'
import type { SplitWorkerPayload } from '../split-pdf/types'
import type { WorkerRequest } from '../worker-protocol'

type Fault = 'error' | 'messageerror' | 'invalid-result' | 'wait'

function workerSetup(t: test.TestContext, fault: Fault) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker')
  const instances: TestWorker[] = []
  let notifyStarted: () => void
  const started = new Promise<void>((resolve) => { notifyStarted = resolve })
  class TestWorker extends EventTarget {
    terminated = 0

    constructor() {
      super()
      instances.push(this)
    }

    postMessage(request: WorkerRequest<MergeWorkerPayload | SplitWorkerPayload>) {
      if (request.type !== 'process') return
      notifyStarted()
      if (this === instances[0] && fault === 'wait') return
      queueMicrotask(() => {
        if (this === instances[0] && (fault === 'error' || fault === 'messageerror')) {
          this.dispatchEvent(Object.assign(new Event(fault), { message: 'Temporary Worker failure' }))
          return
        }
        const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46])
        const result = this === instances[0] && fault === 'invalid-result'
          ? 'sources' in request.payload ? { bytes: new Uint8Array(), pageCount: 0 } : []
          : 'sources' in request.payload ? { bytes, pageCount: 2 } : request.payload.groups.map(pages => ({ bytes, pages }))
        this.dispatchEvent(new MessageEvent('message', { data: { type: 'result', jobId: request.jobId, result } }))
      })
    }

    terminate() { this.terminated++ }
  }
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: TestWorker })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Worker', original)
    else Reflect.deleteProperty(globalThis, 'Worker')
  })
  return { instances, started }
}

function processorSetup(t: test.TestContext, kind: 'merge' | 'split') {
  const file = new File(['%PDF-1.4'], 'report.pdf', { type: 'application/pdf' })
  const processor = kind === 'merge' ? new MergePdfProcessor() : new SplitPdfProcessor()
  t.after(() => processor.dispose())
  const run = (signal?: AbortSignal) => processor instanceof MergePdfProcessor
    ? processor.process({ files: [file, file] }, { signal })
    : processor.process({ file, pageCount: 2, groups: [[1, 2]] }, { signal })
  return { run }
}

for (const kind of ['merge', 'split'] as const) {
  for (const fault of ['error', 'messageerror', 'invalid-result'] as const) {
    test(`${kind} retries with a new Worker after ${fault}`, async (t) => {
      const { instances } = workerSetup(t, fault)
      const { run } = processorSetup(t, kind)
      await assert.rejects(run(), error => error instanceof ProcessingError && error.code === 'worker-error')
      assert.equal(instances[0]?.terminated, 1)
      await run()
      assert.equal(instances.length, 2)
      assert.equal(instances[1]?.terminated, 0)
    })
  }

  test(`${kind} cancellation clears the failed job and allows retry`, async (t) => {
    const { instances, started } = workerSetup(t, 'wait')
    const { run } = processorSetup(t, kind)
    const controller = new AbortController()
    const first = run(controller.signal)
    await started
    controller.abort()
    await assert.rejects(first, error => error instanceof ProcessingError && error.code === 'cancelled')
    assert.equal(getEventListeners(controller.signal, 'abort').length, 0)
    assert.equal(instances[0]?.terminated, 1)
    await run()
    assert.equal(instances.length, 2)
  })
}
