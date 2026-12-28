import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { ref, shallowRef, computed, watch, effectScope } from 'vue'
import { parse } from 'vue/compiler-sfc'
import { compressionQuality } from '../app/processing/image-compression/constraints.ts'
import { heifContainerType, transformEncoderQuality } from '../app/processing/image-transform/constraints.ts'

const source = await readFile(new URL('../app/composables/useImageTransformOutput.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source.replace(/^import .*$/gm, '').replace('export function', 'function'), {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None },
}).outputText.replace(/^export \{\};?$/gm, '')

function session(t, process) {
  const created = [], revoked = [], anchors = [], cleanups = []
  let disposed = 0
  const output = vm.runInNewContext(compiled + '\nuseImageTransformOutput()', {
    ref, shallowRef, computed, AbortController,
    onBeforeUnmount: fn => cleanups.push(fn),
    ImageTransformProcessor: class { process = process; dispose() { disposed++ } },
    imageCompressionError: cause => cause,
    transformFilename: () => 'photo-converted.jpg',
    formatImageBytes: size => `${size} B`,
    URL: {
      createObjectURL(blob) { const url = `blob:review-${created.length}`; created.push({ url, blob }); return url },
      revokeObjectURL: url => revoked.push(url),
    },
    document: {
      createElement: () => ({ click() { anchors.push({ href: this.href, download: this.download }) }, remove() {} }),
      body: { append() {} },
    },
    setTimeout, clearTimeout,
  })
  t.after(() => cleanups.forEach(fn => fn()))
  return { output, created, revoked, anchors, disposed: () => disposed }
}
const input = { kind: 'convert', file: new File(['original'], 'photo.png'), mimeType: 'image/jpeg' }
const result = { blob: new Blob(['converted'], { type: 'image/jpeg' }), mimeType: 'image/jpeg', width: 128, height: 128 }

test('completed transforms download the actual output blob with a matching filename and release URLs on reset', async (t) => {
  const view = session(t, async () => result)
  await view.output.runTransform(input)
  assert.equal(view.output.result.value.blob, result.blob)
  assert.equal(view.output.processing.value, false)
  view.output.downloadImage()
  assert.equal(view.created[1].blob, result.blob)
  assert.deepEqual(view.anchors, [{ href: 'blob:review-1', download: 'photo-converted.jpg' }])
  view.output.outputPreviewOpen.value = true
  view.output.resetOutput()
  assert.equal(view.output.outputPreviewOpen.value, false)
  assert.equal(view.output.result.value, null)
  assert.deepEqual(view.revoked, ['blob:review-0', 'blob:review-1'])
})

test('cancelled or replaced transforms cannot publish late results or overwrite a newer result', async (t) => {
  const jobs = []
  const view = session(t, (_input, context) => new Promise(resolve => jobs.push({ resolve, signal: context.signal })))
  const first = view.output.runTransform(input)
  view.output.cancelTransform()
  assert.equal(jobs[0].signal.aborted, true)
  assert.equal(view.output.processing.value, false)
  const second = view.output.runTransform(input)
  jobs[1].resolve(result)
  await second
  jobs[0].resolve({ ...result, blob: new Blob(['old']) })
  await first
  assert.equal(view.output.result.value.blob, result.blob)
  assert.equal(view.created.length, 1)
  assert.ok(view.disposed() > 0)
})

test('processing errors preserve retry and successful retry clears the old error', async (t) => {
  let attempts = 0
  const view = session(t, async () => {
    if (++attempts === 1) throw new Error('Unsupported encoder')
    return result
  })
  await view.output.runTransform(input)
  assert.equal(view.output.outputError.value, 'Unsupported encoder')
  assert.equal(view.output.processing.value, false)
  assert.equal(view.output.result.value, null)
  await view.output.runTransform(input)
  assert.equal(view.output.outputError.value, '')
  assert.equal(view.output.result.value.blob, result.blob)
})

async function compilePage(name) {
  const source = await readFile(new URL(`../app/pages/image-tools/${name}.vue`, import.meta.url), 'utf8')
  const script = parse(source).descriptor.scriptSetup.content
  return ts.transpileModule(script.replace(/^import .*$/gm, '').replaceAll('import.meta.dev', 'false'), {
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None },
  }).outputText.replace(/^export \{\};?$/gm, '')
}

test('changing compression quality blocks old downloads until the original is recompressed', async (context) => {
  const script = await compilePage('compress-image')
  const scope = effectScope()
  const original = new File(['original photo'], 'photo.jpg', { type: 'image/jpeg' })
  const jobs = [], created = [], revoked = [], downloads = []
  const page = scope.run(() => vm.runInNewContext(script + '\n({ selectImage, quality, compress, cancel, invalidSelection, error, transformStatus, originalUrl, statusMessage, downloadImage, reset, agentState, inputRevision, execution, resultBinding })', {
    ref, shallowRef, computed, watch, AbortController, setTimeout, clearTimeout, compressionQuality,
    useAgentMode: () => ({ isAgentMode: ref(false), mode: ref('normal') }),
    onMounted: callback => callback(),
    definePageMeta() {}, usePageSeo() {}, useBreadcrumbStructuredData() {}, onBeforeUnmount() {},
    useTemplateRef: () => ref(null), useLocalizedTool() {}, useCategoryCopy() {}, useUserMessage: () => message => message,
    useI18n: () => ({ t: key => key }),
    readCompressionImageMetadata: async file => ({ mimeType: file.type, width: 128, height: 128 }),
    imageCompressionError: cause => cause,
    ProcessingError: class extends Error {},
    ImageCompressionProcessor: class {
      process(input, { signal }) { return new Promise((resolve, reject) => jobs.push({ ...input, signal, resolve, reject })) }
      dispose() {}
    },
    calculateSizeSavings: () => ({ isSmaller: true }),
    compressedImageFilename: () => 'photo-compressed.jpg',
    URL: {
      createObjectURL(blob) { created.push(blob); return `blob:${created.length}` },
      revokeObjectURL(url) { revoked.push(url) },
    },
    document: {
      createElement: () => ({ click() { downloads.push(this.href) }, remove() {} }),
      body: { append() {} },
    },
  }))
  context.after(() => { page.reset(); scope.stop() })
  await page.selectImage([original])
  assert.equal(page.inputRevision.value, 1)
  assert.equal(page.execution.value, undefined)
  page.quality.value = 65
  const first = page.compress()
  assert.equal(page.agentState.value, 'processing')
  assert.equal(page.execution.value.id, 1)
  assert.equal(jobs[0].quality, 65)
  jobs[0].resolve(result)
  await first
  assert.equal(page.agentState.value, 'completed')
  assert.equal(page.resultBinding.value['data-agent-execution-id'], 1)
  page.downloadImage()
  page.quality.value = 65
  assert.equal(page.transformStatus.value, 'success')
  page.quality.value = 73
  assert.equal(page.agentState.value, 'stale')
  assert.equal(Object.keys(page.resultBinding.value).length, 0)
  assert.equal(page.transformStatus.value, 'ready')
  assert.equal(page.statusMessage.value, 'pages.compress.settingsChanged')
  assert.equal(page.originalUrl.value, 'blob:1')
  assert.ok(revoked.includes(downloads[0]))
  page.downloadImage()
  page.quality.value = 65
  assert.equal(page.transformStatus.value, 'ready')
  page.downloadImage()
  assert.deepEqual(downloads, ['blob:3'])
  assert.equal(created.length, 3)
  assert.equal(jobs.length, 1)

  page.quality.value = 73
  const second = page.compress()
  assert.equal(page.execution.value.id, 2)
  assert.equal(page.execution.value.inputRevision, 1)
  assert.ok(revoked.includes('blob:2'))
  assert.equal(jobs[1].file, original)
  assert.equal(jobs[1].quality, 73)
  const fresh = new Blob(['new'], { type: 'image/jpeg' })
  jobs[1].resolve({ ...result, blob: fresh })
  await second
  assert.equal(page.transformStatus.value, 'success')
  page.downloadImage()
  assert.equal(created.at(-1), fresh)
  assert.equal(downloads.length, 2)

  const pending = page.compress()
  page.quality.value = 65
  assert.equal(jobs[2].signal.aborted, true)
  jobs[2].resolve(result)
  await pending
  assert.equal(page.agentState.value, 'cancelled')
  assert.equal(page.transformStatus.value, 'ready')
  page.downloadImage()
  assert.equal(downloads.length, 2)

  const cancelled = page.compress()
  await page.compress()
  assert.equal(jobs.length, 4)
  assert.equal(page.execution.value.id, 4)
  page.cancel()
  assert.equal(page.agentState.value, 'cancelled')
  assert.equal(page.execution.value.id, 4)
  assert.equal(jobs[3].signal.aborted, true)
  const retry = page.compress()
  jobs[4].reject(new Error('encode failed'))
  await retry
  jobs[3].resolve(result)
  await cancelled
  assert.equal(page.error.value.message, 'encode failed')
  assert.equal(page.error.value.code, 'processing_failed')
  assert.equal(page.agentState.value, 'error')
  assert.equal(page.execution.value.id, 5)
  assert.equal(Object.keys(page.resultBinding.value).length, 0)
  page.downloadImage()
  assert.equal(created.length, 5)
  assert.equal(downloads.length, 2)

  const old = page.compress()
  const other = new File(['another source'], original.name, { type: 'image/png' })
  await page.selectImage([other])
  const latest = page.compress()
  assert.equal(jobs[5].signal.aborted, true)
  assert.equal(jobs[6].quality, undefined)
  const png = new Blob(['png'], { type: 'image/png' })
  jobs[6].resolve({ ...result, mimeType: png.type, blob: png })
  await latest
  page.quality.value = 78
  jobs[5].resolve(result)
  await old
  assert.equal(page.inputRevision.value, 2)
  assert.equal(page.agentState.value, 'completed')
  assert.equal(page.resultBinding.value['data-agent-execution-id'], 7)
  assert.equal(page.resultBinding.value['data-agent-input-revision'], 2)
  assert.equal(page.resultBinding.value['data-agent-applied-mode'], 'lossless')
  assert.equal(page.transformStatus.value, 'success')
  page.downloadImage()
  assert.equal(created.at(-1), png)
  page.invalidSelection({ code: 'type' })
  assert.equal(page.agentState.value, 'error')
  assert.equal(page.inputRevision.value, 3)
  assert.equal(page.execution.value.id, 7)
  assert.equal(Object.keys(page.resultBinding.value).length, 0)
  page.downloadImage()
  assert.equal(downloads.length, 3)
  assert.equal(page.transformStatus.value, 'idle')
  assert.equal(created.length, 8)
})

const compiledPage = await compilePage('heic-to-jpg')

function previewSession(t, process) {
  const created = [], revoked = [], conversions = []
  let disposed = 0
  const scope = effectScope()
  const page = scope.run(() => vm.runInNewContext(compiledPage + '\n({selectImage, reset, convertImage, file, previewUrl, previewSize, previewOpen, reading, error, previewItems})', {
    ref, shallowRef, computed, watch, AbortController, URL: class extends URL {
      static createObjectURL(blob) { const url = `blob:preview-${created.length}`; created.push({ url, blob }); return url }
      static revokeObjectURL(url) { revoked.push(url) }
    },
    useTemplateRef: () => ref(null),
    definePageMeta() {}, useSeoMeta() {}, useHead() {}, onBeforeUnmount() {},
    heifContainerType, transformEncoderQuality,
    useAgentMode: () => ({ isAgentMode: ref(false), mode: ref('normal') }),
    useAgentDocument() {}, onMounted: callback => callback(),
    useRuntimeConfig: () => ({ public: { siteUrl: 'http://localhost:3001' } }),
    useI18n: () => ({ t: (path) => path, tp: (path, count) => String(count), htmlLang: { value: 'en' }, localePath: (path) => `/en${path}` }),
    usePageSeo() {},
    useLocalizedTool: () => ({ value: { name: 'HEIC to JPG', description: '', seoTitle: '', seoDescription: '', detail: '', badge: '', keywords: '' } }),
    useCategoryCopy: () => ({ value: { name: 'Image Tools', description: '', short: 'Image', hint: '' } }),
    useUserMessage: () => (message) => message,
    ImageTransformProcessor: class { process = process; dispose() { disposed++ } },
    imageCompressionError: cause => cause,
    formatImageBytes: size => `${size} B`,
    useImageTransformOutput: () => ({
      result: ref(null), processing: ref(false), resetOutput() {},
      runTransform: input => conversions.push(input),
    }),
  }))
  t.after(() => { page.reset(); scope.stop() })
  return { page, created, revoked, conversions, disposed: () => disposed }
}

test('HEIC selection displays a PNG preview while preserving the original file for JPEG conversion', async (t) => {
  const original = new File(['heic'], 'photo.heic', { type: 'image/heic' })
  const preview = { ...result, blob: new Blob(['preview'], { type: 'image/png' }), mimeType: 'image/png' }
  const view = previewSession(t, async input => {
    assert.equal(input.file, original)
    assert.equal(input.kind, 'heic')
    assert.equal(input.mimeType, 'image/png')
    return preview
  })
  await view.page.selectImage([original])
  assert.equal(view.created[0].blob, preview.blob)
  assert.equal(view.page.file.value, original)
  assert.equal(view.page.previewUrl.value, 'blob:preview-0')
  assert.equal(view.page.previewSize.value.width, 128)
  assert.equal(view.page.previewItems.value[0].label, 'photo.heic')
  assert.equal(view.page.reading.value, false)
  await view.page.convertImage()
  assert.equal(view.conversions[0].file, original)
  assert.equal(view.conversions[0].mimeType, 'image/jpeg')
  view.page.previewOpen.value = true
  view.page.reset()
  assert.equal(view.page.previewOpen.value, false)
  assert.equal(view.page.previewUrl.value, '')
  assert.deepEqual(view.revoked, ['blob:preview-0'])
})

test('replacing HEIC during decode discards the old preview without disposing the new decode', async (t) => {
  const jobs = []
  const view = previewSession(t, (_input, context) => new Promise(resolve => jobs.push({ resolve, signal: context.signal })))
  const first = view.page.selectImage([new File(['one'], 'first.heic')])
  const second = view.page.selectImage([new File(['two'], 'second.heic')])
  assert.equal(jobs[0].signal.aborted, true)
  const disposedBeforeLateResult = view.disposed()
  jobs[0].resolve(result)
  await first
  assert.equal(view.disposed(), disposedBeforeLateResult)
  assert.equal(view.created.length, 0)
  assert.equal(view.page.reading.value, true)
  jobs[1].resolve(result)
  await second
  assert.equal(view.created.length, 1)
  assert.equal(view.page.previewItems.value[0].label, 'second.heic')
})

test('HEIC preview errors settle loading and retain the original for replacement or retry', async (t) => {
  const original = new File(['invalid'], 'broken.heic')
  const view = previewSession(t, async () => { throw new Error('Unable to decode HEIC') })
  await view.page.selectImage([original])
  assert.equal(view.page.error.value, 'Unable to decode HEIC')
  assert.equal(view.page.file.value, original)
  assert.equal(view.page.reading.value, false)
  assert.equal(view.page.previewUrl.value, '')
  assert.equal(view.created.length, 0)
})
