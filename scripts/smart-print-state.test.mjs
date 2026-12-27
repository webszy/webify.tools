import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import test from 'node:test'
import ts from 'typescript'
import { ref, shallowRef, computed, watch } from 'vue'
import { calculatePrintLayout } from '../app/utils/print-layout/index.ts'
import { ProcessingError } from '../app/processing/errors.ts'
import { movePrintImage, nextPrintRotation } from '../app/utils/smart-print-display.ts'
import { maxPrintImages, printDefaults, printMarginUpperBound } from '../app/processing/smart-print/constraints.ts'
import { getPrintImageQuality } from '../app/utils/smart-print-quality.ts'

const source = await readFile(new URL('../app/composables/useSmartPrint.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source.replace(/^import .*$/gm, '').replace(/^export /gm, ''), {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None },
}).outputText.replace(/^export \{\};?$/gm, '')

function session(t, read = async () => ({ width: 1920, height: 1080 }), inspect = async () => {}, options = {}) {
  const created = [], revoked = [], cleanups = [], reads = [], layouts = [], exports = [], links = [], timers = new Map()
  let nextTimer = 0
  const state = vm.runInNewContext(compiled + '\nuseSmartPrint()', {
    ref, shallowRef, computed, watch, AbortController, ProcessingError, movePrintImage, nextPrintRotation, getPrintImageQuality,
    async generatePrintPdf(input, context) { exports.push({ input, context }); return options.generate ? options.generate(input, context) : new Blob(['PDF'], { type: 'application/pdf' }) },
    setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id },
    clearTimeout(id) { timers.delete(id) },
    document: {
      body: { append(link) { link.attached = true } },
      createElement() { const link = { click() { options.click?.(); link.clicked = true }, remove() { link.attached = false } }; links.push(link); return link },
    },
    maxPrintImages, printDefaults, printMarginUpperBound,
    BLACK_WHITE_MAX_BYTES: 25 * 1024 * 1024,
    async inspectBlackAndWhiteFile(...args) { await inspect(...args); return { mimeType: args[0].type } },
    readCompressionImageMetadata(file, signal) { reads.push({ file, signal }); return read(file, signal) },
    calculatePrintLayout(options) { layouts.push(options); return calculatePrintLayout(options) },
    onBeforeUnmount: cleanup => cleanups.push(cleanup),
    URL: {
      createObjectURL(file) { const url = 'blob:smart-print-' + created.length; created.push({ url, file }); return url },
      revokeObjectURL: url => revoked.push(url),
    },
  })
  t.after(() => cleanups.forEach(cleanup => cleanup()))
  return { state, created, revoked, reads, layouts, exports, links, timers, fireTimers: () => { for (const callback of timers.values()) callback(); timers.clear() }, unmount: () => cleanups.forEach(cleanup => cleanup()) }
}
const file = (name = 'image.png') => new File(['fixture'], name, { type: 'image/png' })
const tick = () => new Promise(resolve => setImmediate(resolve))

test('five mixed images switch Auto to four-up without re-reading files, using only core geometry fields', async (t) => {
  const sizes = [[1920, 1080], [1080, 1920], [1000, 1000], [1200, 900], [900, 1200]]
  let next = 0
  const view = session(t, async () => { const [width, height] = sizes[next++]; return { width, height } })
  await view.state.addFiles(sizes.map((_, index) => file('image-' + index + '.png')))
  assert.equal(view.state.layoutState.value.result.pages.length, 1)
  view.state.mode.value = 4
  assert.equal(view.state.layoutState.value.result.pages.length, 2)
  view.state.orientation.value = 'landscape'
  assert.equal(view.state.layoutState.value.result.pages[0].widthMm, 297)
  assert.equal(view.reads.length, 5)
  assert.equal(view.created.length, 5)
  for (const options of view.layouts) {
    for (const image of options.images) assert.deepEqual(Object.keys(image).sort(), ['heightPx', 'id', 'rotation', 'widthPx'])
    if (options.mode === 'auto') assert.equal('grid' in options, false)
  }
})

test('a failed file does not discard valid neighbors or previously added images', async (t) => {
  const view = session(t, undefined, async selected => {
    if (selected.name === 'bad.png') throw new ProcessingError('invalid-input', 'invalid')
  })
  await view.state.addFiles([file('first.png')])
  await view.state.addFiles([file('second.png'), file('bad.png'), file('third.png')])
  assert.deepEqual(Array.from(view.state.images.value, image => image.name), ['first.png', 'second.png', 'third.png'])
  assert.equal(view.state.issues.value[0].name, 'bad.png')
  assert.equal(view.state.completed.value, 3)
  assert.equal(view.state.reading.value, false)
})

test('appending same-name files gives stable unique IDs; removal and clear release owned URLs', async (t) => {
  const view = session(t)
  const same = file()
  await view.state.addFiles([same])
  const first = view.state.images.value[0]
  await view.state.addFiles([same])
  assert.notEqual(first.id, view.state.images.value[1].id)
  assert.equal(view.state.images.value[0].id, first.id)
  view.state.remove(first.id)
  assert.deepEqual(view.revoked, [first.previewUrl])
  assert.equal(view.state.images.value.length, 1)
  view.state.clear()
  assert.equal(view.state.images.value.length, 0)
  assert.equal(view.revoked.length, 2)
})

test('clear and a newer batch ignore old decode completion without resetting newer state', async (t) => {
  let resolveOld
  const view = session(t, selected => selected.name === 'old.png'
    ? new Promise(resolve => { resolveOld = resolve }) : Promise.resolve({ width: 100, height: 200 }))
  const old = view.state.addFiles([file('old.png')])
  await tick()
  view.state.clear()
  assert.equal(view.reads[0].signal.aborted, true)
  await view.state.addFiles([file('new.png')])
  resolveOld({ width: 500, height: 500 })
  await old
  assert.deepEqual(Array.from(view.state.images.value, image => image.name), ['new.png'])
  assert.equal(view.created.length, 1)
  assert.equal(view.state.reading.value, false)
})

test('removing an existing image during a pending batch cannot resurrect it', async (t) => {
  let resolvePending
  const view = session(t, selected => selected.name === 'later.png'
    ? new Promise(resolve => { resolvePending = resolve }) : Promise.resolve({ width: 100, height: 100 }))
  await view.state.addFiles([file('first.png')])
  const pending = view.state.addFiles([file('later.png')])
  await tick()
  view.state.remove(view.state.images.value[0].id)
  resolvePending({ width: 100, height: 100 })
  await pending
  assert.deepEqual(Array.from(view.state.images.value, image => image.name), ['later.png'])
  assert.equal(view.revoked.length, 1)
})

test('cancel and unmount abort pending work, preserve valid images until cleanup, and release every URL', async (t) => {
  let resolvePending
  const view = session(t, selected => selected.name === 'pending.png'
    ? new Promise(resolve => { resolvePending = resolve }) : Promise.resolve({ width: 100, height: 100 }))
  await view.state.addFiles([file('good.png')])
  const pending = view.state.addFiles([file('pending.png')])
  await tick()
  view.state.cancel()
  resolvePending({ width: 200, height: 200 })
  await pending
  assert.equal(view.state.images.value.length, 1)
  view.unmount()
  assert.equal(view.state.images.value.length, 0)
  assert.deepEqual(view.revoked, view.created.map(entry => entry.url))
})

test('the cumulative twenty-image limit rejects a batch with an explicit issue', async (t) => {
  const view = session(t)
  await view.state.addFiles(Array.from({ length: 20 }, (_, index) => file('image-' + index + '.png')))
  await view.state.addFiles([file('excess.png')])
  assert.equal(view.state.images.value.length, 20)
  assert.equal(view.state.issues.value[0].code, 'limit')
  assert.equal(view.reads.length, 20)
})

test('invalid settings clear the result while retaining files and recover without decoding', async (t) => {
  const view = session(t)
  await view.state.addFiles([file()])
  assert.ok(view.state.layoutState.value.result)
  view.state.marginInput.value = ''
  assert.equal(view.state.layoutState.value.result, null)
  assert.equal(view.state.layoutState.value.error, 'margin')
  view.state.marginInput.value = '10'
  view.state.mode.value = 4
  view.state.gapInput.value = '190'
  assert.equal(view.state.layoutState.value.result, null)
  assert.equal(view.state.layoutState.value.error, 'layout')
  view.state.gapInput.value = '5'
  assert.equal(view.state.layoutState.value.result.pages.length, 1)
  assert.equal(view.state.images.value.length, 1)
  assert.equal(view.reads.length, 1)
})

test('drag insertion and move buttons send the new order to both real layout modes without new resources', async (t) => {
  const view = session(t)
  await view.state.addFiles(Array.from({ length: 5 }, (_, index) => file(`image-${index}.png`)))
  const originals = [...view.state.images.value]
  const ids = originals.map(image => image.id)
  view.state.reorder(ids[4], ids[0], 'before')
  assert.deepEqual(Array.from(view.state.images.value, image => image.id), [ids[4], ...ids.slice(0, 4)])
  for (const mode of ['auto', 4]) {
    view.state.mode.value = mode
    assert.deepEqual(Array.from(view.state.layoutState.value.result.pages.flatMap(page => page.items), item => item.imageId), [ids[4], ...ids.slice(0, 4)])
  }
  view.state.reorder(ids[4], ids[3], 'after')
  assert.deepEqual(Array.from(view.state.images.value, image => image.id), ids)
  view.state.move(ids[0], 1)
  assert.deepEqual(Array.from(view.state.images.value, image => image.id), [ids[1], ids[0], ...ids.slice(2)])
  view.state.move(ids[0], -1)
  view.state.move(ids[0], -1)
  view.state.move(ids[4], 1)
  view.state.reorder(ids[2], ids[2], 'before')
  view.state.reorder('missing', ids[0], 'after')
  view.state.reorder(ids[0], 'missing', 'after')
  assert.deepEqual(Array.from(view.state.images.value), originals)
  assert.equal(new Set(view.state.images.value.map(image => image.id)).size, 5)
  assert.equal(view.reads.length, 5)
  assert.equal(view.created.length, 5)
  assert.equal(view.revoked.length, 0)
})

test('rotation updates real Auto and grid geometry, retaining original files, dimensions, URLs and IDs', async (t) => {
  const view = session(t)
  await view.state.addFiles([file('landscape.png'), file('other.png')])
  const original = view.state.images.value[0]
  for (const mode of ['auto', 4]) {
    view.state.mode.value = mode
    const initial = JSON.stringify(view.state.layoutState.value.result)
    for (const angle of [90, 180, 270, 0]) {
      view.state.rotate(original.id)
      const current = view.state.images.value[0]
      for (const field of ['id', 'file', 'widthPx', 'heightPx', 'previewUrl']) assert.equal(current[field], original[field])
      assert.equal(current.rotation, angle)
      const result = view.state.layoutState.value.result
      const item = result.pages.flatMap(page => page.items).find(item => item.imageId === original.id)
      assert.equal(item.rotation, angle)
      assert.ok(Math.abs(item.widthMm / item.heightMm - (angle % 180 ? 1080 / 1920 : 1920 / 1080)) < 1e-9)
      if (angle === 90) assert.notEqual(JSON.stringify(result), initial)
      if (angle === 0) assert.equal(JSON.stringify(result), initial)
    }
  }
  assert.equal(view.reads.length, 2)
  assert.equal(view.created.length, 2)
  view.state.clear()
  assert.equal(view.state.layoutState.value.result.pages.length, 0)
  assert.deepEqual(view.revoked, view.created.map(entry => entry.url))
})

test('pending appends retain edits to earlier images instead of restoring old order or rotation', async (t) => {
  let resolvePending
  const view = session(t, selected => selected.name === 'later.png'
    ? new Promise(resolve => { resolvePending = resolve }) : Promise.resolve({ width: 600, height: 400 }))
  await view.state.addFiles([file('first.png'), file('second.png')])
  const first = view.state.images.value[0]
  const pending = view.state.addFiles([file('later.png')])
  await tick()
  view.state.move(first.id, 1)
  view.state.rotate(first.id)
  resolvePending({ width: 400, height: 600 })
  await pending
  assert.deepEqual(Array.from(view.state.images.value, image => image.name), ['second.png', 'first.png', 'later.png'])
  assert.equal(view.state.images.value[1].rotation, 90)
})

test('export rejects stale snapshots, prevents concurrency and cleans download links/URLs', async t => {
  let finish
  const view = session(t, undefined, undefined, { generate: () => new Promise(resolve => { finish = resolve }) })
  assert.equal(view.state.canExport.value, false)
  await view.state.downloadPdf()
  assert.equal(view.exports.length, 0)
  await view.state.addFiles([file('one.png'), file('two.png')])
  const original = JSON.stringify(view.state.layoutState.value.result)
  const exportTask = view.state.downloadPdf()
  assert.equal(view.state.exporting.value, true)
  assert.equal(view.state.canExport.value, false)
  await view.state.downloadPdf()
  assert.equal(view.exports.length, 1)
  const image = view.state.images.value[0]
  view.state.rotate(image.id)
  view.state.move(image.id, 1)
  view.state.remove(image.id)
  assert.equal(JSON.stringify(view.exports[0].input.layout), original)
  assert.equal(view.exports[0].input.images[0].file, image.file)
  assert.deepEqual(Object.keys(view.exports[0].input.images[0]).sort(), ['file', 'heightPx', 'id', 'widthPx'])
  finish(new Blob(['PDF'], { type: 'application/pdf' }))
  await exportTask
  assert.equal(view.state.exporting.value, false)
  assert.equal(view.exports[0].context.signal.aborted, true)
  assert.equal(view.state.downloadStarted.value, false)
  assert.equal(view.state.exportChanged.value, true)
  assert.equal(view.links.length, 0)
  const fresh = view.state.downloadPdf()
  assert.equal(view.exports[1].input.images.length, 1)
  assert.equal(view.exports[1].input.images[0].file.name, 'two.png')
  finish(new Blob(['PDF'], { type: 'application/pdf' }))
  await fresh
  assert.equal(view.state.downloadStarted.value, true)
  assert.equal(view.links[0].download, 'smart-print-a4.pdf')
  assert.equal(view.links[0].clicked, true)
  assert.equal(view.links[0].attached, false)
  const downloadUrl = view.links[0].href
  assert.equal(view.revoked.includes(downloadUrl), false)
  view.fireTimers()
  assert.equal(view.revoked.filter(url => url === downloadUrl).length, 1)
  assert.equal(view.reads.length, 2)
})

test('renderer and download failures retain valid images and allow a successful retry', async t => {
  let fail = true
  const view = session(t, undefined, undefined, { generate: async () => {
    if (fail) throw new ProcessingError('processing-failed', 'pdfTooLarge')
    return new Blob(['PDF'], { type: 'application/pdf' })
  } })
  await view.state.addFiles([file()])
  await view.state.downloadPdf()
  assert.equal(view.state.exportError.value, 'pdfTooLarge')
  assert.equal(view.state.images.value.length, 1)
  assert.equal(view.links.length, 0)
  fail = false
  await view.state.downloadPdf()
  assert.equal(view.state.exportError.value, '')
  assert.equal(view.links[0].clicked, true)
  const blocked = session(t, undefined, undefined, { click: () => { throw new Error('download blocked') } })
  await blocked.state.addFiles([file()])
  await blocked.state.downloadPdf()
  assert.equal(blocked.state.exportError.value, 'pdfDownloadFailed')
  assert.equal(blocked.links[0].attached, false)
  assert.equal(blocked.revoked.includes(blocked.links[0].href), true)
})

test('cancel, clear and unmount suppress late export completion and release owned download resources', async t => {
  for (const action of ['cancelExport', 'clear', 'unmount']) {
    let finish
    const view = session(t, undefined, undefined, { generate: () => new Promise(resolve => { finish = resolve }) })
    await view.state.addFiles([file()])
    const pending = view.state.downloadPdf()
    if (action === 'unmount') view.unmount()
    else view.state[action]()
    assert.equal(view.exports[0].context.signal.aborted, true)
    finish(new Blob(['PDF']))
    await pending
    assert.equal(view.links.length, 0)
    assert.equal(view.state.exporting.value, false)
  }
  const view = session(t)
  await view.state.addFiles([file()])
  await view.state.downloadPdf()
  await view.state.downloadPdf()
  assert.equal(view.timers.size, 2, 'Successive downloads each keep their grace period')
  view.unmount()
  assert.equal(view.timers.size, 0)
  assert.deepEqual(new Set(view.revoked), new Set(view.created.map(entry => entry.url)))
})

test('quality advice follows actual boxes through layout changes, rotation and ordering without decoding again', async t => {
  const view = session(t)
  await view.state.addFiles([file('one.png'), file('two.png'), file('three.png'), file('four.png')])
  view.state.mode.value = 1
  const first = view.state.images.value[0]
  const oneUp = view.state.qualityById.value[first.id].dpi
  view.state.mode.value = 4
  assert.ok(view.state.qualityById.value[first.id].dpi > oneUp)
  view.state.rotate(first.id)
  view.state.move(first.id, 1)
  for (const page of view.state.layoutState.value.result.pages) for (const item of page.items) {
    const source = view.state.images.value.find(image => image.id === item.imageId)
    assert.deepEqual(view.state.qualityById.value[item.imageId], getPrintImageQuality(source, item))
  }
  assert.equal(view.reads.length, 4)
  assert.equal(view.created.length, 4)
})

test('very low DPI and small margins advise without blocking downloads; invalid layouts remove stale advice', async t => {
  const view = session(t, async () => ({ width: 1000, height: 500 }))
  await view.state.addFiles([file()])
  view.state.mode.value = 1
  assert.equal(view.state.veryLowCount.value, 1)
  assert.equal(view.state.canExport.value, true)
  view.state.mode.value = 4
  assert.equal(view.state.veryLowCount.value, 0)
  view.state.marginInput.value = '0'
  assert.equal(view.state.smallMargin.value, true)
  assert.equal(view.state.canExport.value, true)
  view.state.marginInput.value = ''
  assert.equal(view.state.smallMargin.value, false)
  assert.deepEqual(Object.keys(view.state.qualityById.value), [])
  assert.equal(view.state.veryLowCount.value, 0)
  assert.equal(view.state.canExport.value, false)
  assert.equal(view.state.images.value.length, 1)
})
