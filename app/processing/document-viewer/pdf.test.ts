import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { PDF_PASSWORD_MESSAGE, PDF_UNREADABLE_MESSAGE } from './messages'
import type { openPdf as OpenPdf } from './pdf'

// Exercise the real wrapper with deferred PDF.js tasks, without requiring a canvas backend.
const source = await readFile(new URL('./pdf.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source.replace(/^import .*$/gm, '').replace('export async function', 'async function'), {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
}).outputText.replace(/^export \{\};?$/gm, '')

function harness() {
  const tasks: Array<{ promise: Promise<void>, resolve: () => void, reject: (error: Error) => void, cancellations: number, cancel: () => void }> = []
  let destroyed = false
  const page = {
    getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
    getAnnotations: async () => [],
    cleanup() {},
    render() {
      // eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- The deferred PDF render task resolves without a value.
      const deferred = Promise.withResolvers<void>()
      const task = { ...deferred, cancellations: 0, cancel() { this.cancellations++ } }
      tasks.push(task)
      return task
    },
  }
  const open = vm.runInNewContext(`${compiled}\nopenPdf`, {
    ProcessingError, throwIfProcessingAborted, PDF_PASSWORD_MESSAGE, PDF_UNREADABLE_MESSAGE,
    isSafeLinkUrl: () => false,
    securePdfParams: (bytes: Uint8Array) => ({ data: bytes }),
    loadPdfjs: async () => ({ getDocument: () => ({ promise: Promise.resolve({
      numPages: 2,
      getPage: async () => page,
      destroy: async () => { destroyed = true },
    }) }) }),
  }) as typeof OpenPdf
  return { open: () => open(new TextEncoder().encode('%PDF-1.7')), tasks, destroyed: () => destroyed }
}

const canvas = () => ({ style: {}, width: 0, height: 0 }) as HTMLCanvasElement
const tick = () => new Promise<void>(resolve => setImmediate(resolve))
const cancelled = () => Object.assign(new Error('cancelled'), { name: 'RenderingCancelledException' })

test('aborting a page cancels its task and waits before reusing the canvas', async () => {
  const h = harness()
  const pdf = await h.open()
  const target = canvas()
  const controller = new AbortController()
  const first = pdf.renderPage(1, target, 300, controller.signal)
  const firstRejected = assert.rejects(first, { code: 'cancelled' })
  await tick()
  assert.equal(h.tasks.length, 1)
  controller.abort()
  assert.equal(h.tasks[0]!.cancellations, 1)
  const second = pdf.renderPage(1, target, 400)
  await tick()
  assert.equal(h.tasks.length, 1, 'replacement must wait for the old task to settle')
  assert.equal(target.width, 300, 'do not resize a canvas still owned by PDF.js')
  h.tasks[0]!.reject(cancelled())
  await firstRejected
  await tick()
  assert.equal(h.tasks.length, 2)
  h.tasks[1]!.resolve()
  assert.equal((await second).width, 400)
  await pdf.destroy()
})

test('destroy cancels all concurrent page tasks, not just the last one', async () => {
  const h = harness()
  const pdf = await h.open()
  const first = pdf.renderPage(1, canvas(), 300)
  const second = pdf.renderPage(2, canvas(), 300)
  const rejected = [assert.rejects(first, { code: 'cancelled' }), assert.rejects(second, { code: 'cancelled' })]
  await tick()
  await pdf.destroy()
  assert.equal(h.destroyed(), true)
  assert.equal(h.tasks.length, 2)
  for (const task of h.tasks) {
    assert.equal(task.cancellations, 1)
    task.reject(cancelled())
  }
  await Promise.all(rejected)
})

test('completed renders remove their abort listener', async () => {
  const h = harness()
  const pdf = await h.open()
  const controller = new AbortController()
  const result = pdf.renderPage(1, canvas(), 300, controller.signal)
  await tick()
  h.tasks[0]!.resolve()
  await result
  controller.abort()
  assert.equal(h.tasks[0]!.cancellations, 0)
  await pdf.destroy()
})
