import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'
import ts from 'typescript'
import { parse } from 'vue/compiler-sfc'
import { computed, effectScope, nextTick, ref, shallowRef, watch } from 'vue'
import { readableFields } from '../app/agent/tools/exif-viewer.ts'
import { normalizeMetadata } from '../app/processing/exif-viewer/presentation.ts'
import { formatImageBytes } from '../app/processing/image-compression/image.ts'

// Exercise the real page state with Vue's reactivity and a deliberately late reader.
const { descriptor } = parse(await readFile(new URL('../app/pages/metadata-tools/exif-viewer.vue', import.meta.url), 'utf8'))
const compiled = ts.transpileModule(descriptor.scriptSetup.content.replace(/^import .*$/gm, '').replaceAll('import.meta.dev', 'false'), {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None },
}).outputText.replace(/^export \{\};?$/gm, '')

function session(t, reader) {
  const created = [], revoked = [], cleanups = []
  const scope = effectScope()
  class PageURL extends URL {
    static createObjectURL(file) { const url = `blob:exif-${created.length}`; created.push({ url, file }); return url }
    static revokeObjectURL(url) { revoked.push(url) }
  }
  const page = scope.run(() => vm.runInNewContext(compiled + '\n({file,inspection,previewUrl,previewOpen,reading,showReading,error,selectImage,replaceImage,reset,view,agentField,outcome,agentState})', {
    ref, shallowRef, computed, watch, nextTick, AbortController, URL: PageURL,
    readImageMetadata: reader, normalizeMetadata, formatImageBytes, readableFields,
    setTimeout, clearTimeout,
    definePageMeta() {}, useSeoMeta() {}, useHead() {},
    useRuntimeConfig: () => ({ public: { siteUrl: 'http://localhost:3001' } }),
    useLocaleRoute: () => ({ localePath: path => `/en${path}` }),
    useI18n: () => ({ t: (path) => path, tp: (_path, count) => String(count), htmlLang: { value: 'en' }, localePath: (path) => `/en${path}` }),
    useAgentMode: () => ({ mode: ref('normal'), isAgentMode: ref(false) }), useAgentDocument() {}, onMounted: fn => fn(),
    usePageSeo() {}, useBreadcrumbStructuredData() {},
    useLocalizedTool: () => ({ value: { name: 'EXIF Viewer', description: '', seoTitle: '', seoDescription: '', detail: '', badge: '', keywords: '' } }),
    useCategoryCopy: () => ({ value: { name: 'Metadata Tools', description: '', short: 'Metadata', hint: '' } }),
    useUserMessage: () => (message) => message,
    useTemplateRef: () => ref(null),
    onBeforeUnmount: fn => cleanups.push(fn),
  }))
  const unmount = () => { cleanups.forEach(fn => fn()); scope.stop() }
  t.after(unmount)
  return { page, created, revoked, unmount }
}

const image = name => new File(['local image'], name, { type: 'image/jpeg' })
const info = model => ({ mimeType: 'image/jpeg', width: 640, height: 480, raw: { Model: model }, metadataError: '' })

test('EXIF contract exposes only present, approved tags while preserving display fallbacks', async (t) => {
  const raw = { Model: 'Camera', Lens: 'Alternate lens tag', ApertureValue: 4, ISO: null, ISOSpeedRatings: 80, Artist: 'Owner' }
  const { page } = session(t, async () => ({ ...info(''), raw }))
  await page.selectImage([image('photo.jpg')])
  assert.equal(page.outcome.value, 'metadata')
  const rows = page.view.value.sections.flatMap(section => section.fields)
  for (const [key, value] of [['LensModel', 'Alternate lens tag'], ['FNumber', 'f/4'], ['ISO', '80'], ['Artist', 'Owner']]) {
    assert.equal(rows.find(row => row.key === key)?.value, value)
    assert.equal(page.agentField(key), undefined)
  }
  assert.equal(page.agentField('Model'), 'Model')
  await page.replaceImage()
  assert.equal(page.agentField('Model'), undefined)
})

test('EXIF page ignores late A after B, and can reselect the same A', async (t) => {
  const jobs = []
  const { page, created, revoked } = session(t, (file, signal) => new Promise(resolve => jobs.push({ file, signal, resolve })))
  const a = image('A.jpg'), b = image('B.jpg')
  const first = page.selectImage([a])
  const second = page.selectImage([b])
  assert.equal(jobs[0].signal.aborted, true)
  jobs[1].resolve(info('B'))
  await second
  jobs[0].resolve(info('Late A'))
  await first
  assert.equal(page.file.value, b)
  assert.equal(page.inspection.value.raw.Model, 'B')
  assert.equal(page.reading.value, false)
  assert.deepEqual(revoked, [created[0].url])
  const third = page.selectImage([a])
  jobs[2].resolve(info('A again'))
  await third
  assert.equal(page.file.value, a)
  assert.equal(page.inspection.value.raw.Model, 'A again')
  assert.notEqual(page.previewUrl.value, created[0].url)
  assert.deepEqual(revoked, [created[0].url, created[1].url])
})

test('replace and unmount release URLs, close preview, and abort pending metadata', async (t) => {
  let signal, resolve
  const state = session(t, (_file, current) => { signal = current; return new Promise(done => { resolve = done }) })
  const pending = state.page.selectImage([image('pending.jpg')])
  state.page.previewOpen.value = true
  await state.page.replaceImage()
  assert.equal(signal.aborted, true)
  assert.equal(state.page.previewOpen.value, false)
  assert.equal(state.page.file.value, null)
  assert.equal(state.page.inspection.value, null)
  assert.equal(state.page.error.value, '')
  assert.deepEqual(state.revoked, [state.created[0].url])
  resolve(info('late'))
  await pending
  assert.equal(state.page.inspection.value, null)
  const next = state.page.selectImage([image('unmount.jpg')])
  state.unmount()
  assert.equal(signal.aborted, true)
  resolve(info('after unmount'))
  await next
  assert.equal(state.page.previewUrl.value, '')
  assert.deepEqual(state.revoked, state.created.map(item => item.url))
})

test('metadata failure preserves basic inspection, while decode failure permits retry', async (t) => {
  let attempts = 0
  const { page, revoked } = session(t, async () => {
    if (++attempts === 1) throw new Error('Decoder failed')
    return { ...info('partial'), metadataError: 'Unable to read image metadata.' }
  })
  await page.selectImage([image('broken.jpg')])
  assert.equal(page.error.value, 'Unable to read this image.')
  assert.equal(page.file.value, null)
  assert.equal(revoked.length, 1)
  await page.selectImage([image('readable.jpg')])
  assert.equal(page.error.value, '')
  assert.ok(page.previewUrl.value)
  assert.equal(page.inspection.value.metadataError, 'Unable to read image metadata.')
  assert.equal(page.agentState.value, 'error')
  assert.equal(page.outcome.value, undefined)
  assert.equal(page.agentField('Model'), undefined)
  assert.equal(page.view.value.sections[0].fields.find(field => field.label === 'Dimensions').value, '640 × 480')
})
