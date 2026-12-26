import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { setImmediate } from 'node:timers/promises'
import vm from 'node:vm'
import ts from 'typescript'
import { computed, effectScope, ref, shallowRef, watch } from 'vue'
import { retainedSegments, segmentsDuration } from '../app/processing/video-trimmer/range.ts'

// Exercise the real composable with a non-cooperative processor. A real Worker
// terminated by the browser cannot reliably produce a deliberately late success.
async function compile(name) {
  const code = await readFile(new URL(`../app/composables/${name}.ts`, import.meta.url), 'utf8')
  return ts.transpileModule(code.replace(/^import .*$/gm, '').replace(/^export /gm, ''), {
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None },
  }).outputText
}
const code = [await compile('useStaleResult'), await compile('useVideoTrimmer'), 'useVideoTrimmer()'].join('\n')

function workspace(t) {
  const scope = effectScope()
  const jobs = []
  const urls = []
  const tool = scope.run(() => vm.runInNewContext(code, {
    computed, ref, shallowRef, watch, File, AbortController, retainedSegments, segmentsDuration,
    onMounted() {}, onBeforeUnmount() {},
    URL: { createObjectURL(file) { urls.push(file); return 'blob:trim-' + urls.length }, revokeObjectURL() {} },
    videoByteLimit: () => 1024, detectVideoContainer: async () => 'MP4',
    createTrimEngine: () => ({ async load() { this.loaded = true }, terminate() { this.terminated = true } }),
    trimCapabilities: async () => ({ precise: true }),
    inspectTrimSource: async () => ({ durationMs: 4000 }),
    trimmedFilename: () => 'result.mp4',
    trimFailure: () => ({ code: 'processing' }),
    trimVideo(file, source, options, engine, context) {
      const job = Promise.withResolvers()
      jobs.push({ ...job, engine, ...context })
      return job.promise
    },
  }))
  t.after(() => { tool.reset(); scope.stop() })
  return { tool, jobs, urls }
}

const output = { summary: { container: 'mp4' }, bytes: new Uint8Array([1]), mode: 'precise' }

test('a transient range change stops an encode and its late success cannot overwrite a new result', async (t) => {
  const { tool, jobs, urls } = workspace(t)
  await tool.select(new File(['input'], 'video.mp4'))
  tool.mode.value = 'precise'
  const old = tool.process()
  await setImmediate()
  assert.equal(tool.phase.value, 'processing')
  tool.range.value = { start: 1000, end: 3000 }
  tool.range.value = { start: 0, end: 4000 }
  assert.equal(tool.phase.value, 'cancelled')
  assert.ok(jobs[0].signal.aborted && jobs[0].engine.terminated)
  assert.equal(tool.validResult.value, false)
  const current = tool.process()
  await setImmediate()
  jobs[1].resolve(output)
  await current
  const result = tool.result.value
  assert.equal(result.task.id, 2)
  assert.equal(result.task.inputRevision, 1)
  jobs[0].onStage('verifying')
  jobs[0].resolve(output)
  await old
  assert.equal(tool.phase.value, 'completed')
  assert.equal(tool.validResult.value, true)
  assert.equal(tool.result.value, result)
  assert.deepEqual(urls, [result.file])
})

test('same-file reselection isolates a late failure and cleanup from the active encode', async (t) => {
  const { tool, jobs } = workspace(t)
  const file = new File(['input'], 'video.mp4')
  await tool.select(file)
  tool.mode.value = 'precise'
  const old = tool.process()
  await setImmediate()
  await tool.select(file)
  tool.mode.value = 'precise'
  assert.ok(jobs[0].signal.aborted && jobs[0].engine.terminated)
  const current = tool.process()
  await setImmediate()
  jobs[0].onStage('verifying')
  jobs[0].reject(new Error('late encoder failure'))
  await old
  assert.equal(tool.stage.value, 'exporting')
  assert.equal(tool.busy.value, true)
  assert.equal(tool.error.value, null)
  assert.equal(tool.result.value, null)
  assert.ok(!jobs[1].signal.aborted && !jobs[1].engine.terminated)
  jobs[1].resolve(output)
  await current
  assert.equal(tool.validResult.value, true)
  assert.equal(tool.result.value.task.id, 2)
  assert.equal(tool.result.value.task.inputRevision, 2)
})
