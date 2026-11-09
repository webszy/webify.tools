import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { documentMetadataCopy } from '../app/i18n/document-metadata.ts'
import { fixtureDocx, fixturePdf, fixturePptx, fixtureSecret, fixtureXlsx, fixtureXmp } from '../app/processing/document-metadata/fixtures.ts'
import { inspectDocument, verifyDocument } from '../app/processing/document-metadata/engine.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-document-metadata-evidence')
const directory = mkdtempSync(join(tmpdir(), 'webify-document-metadata-fixtures-'))
mkdirSync(evidence, { recursive: true })
const report = { origin, browser: 'Google Chrome', passed: [], layouts: [], downloads: [], errors: [], consoleErrors: [], privateConsole: [], privateRequests: [], mutations: [], externalRequests: [] }
const fixtureBytes = { pdf: await fixturePdf(), docx: fixtureDocx(), xlsx: fixtureXlsx(), pptx: fixturePptx() }
const fixtures = {}
for (const [format, bytes] of Object.entries(fixtureBytes)) {
  fixtures[format] = join(directory, `private-document-metadata.${format}`)
  writeFileSync(fixtures[format], bytes)
}
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: !process.argv.includes('--headed'),
})
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 } })
await context.route('**/*', async (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) {
    report.externalRequests.push({ url: request.url(), method: request.method(), body: request.postData() })
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  }
  else await route.continue()
})
context.on('request', (request) => {
  const item = { url: request.url(), method: request.method(), body: request.postData() }
  const contents = item.url + (item.body ?? '')
  if (contents.includes('private-document-metadata') || contents.includes(fixtureSecret)) report.privateRequests.push(item)
  if (!['GET', 'HEAD'].includes(item.method)) report.mutations.push(item)
})
await context.addInitScript(() => {
  const resources = { workers: new Set(), urls: new Set(), paused: false, pending: [], holdResults: false, results: [] }
  const NativeWorker = Worker
  const create = URL.createObjectURL.bind(URL)
  const revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = (blob) => {
    const url = create(blob)
    resources.urls.add(url)
    return url
  }
  URL.revokeObjectURL = (url) => { resources.urls.delete(url); revoke(url) }
  window.Worker = class extends NativeWorker {
    constructor(...args) {
      super(...args)
      resources.workers.add(this)
      this.addEventListener('message', (event) => {
        if (!resources.holdResults || event.data?.type !== 'result') return
        event.stopImmediatePropagation()
        resources.results.push(() => this.dispatchEvent(new MessageEvent('message', { data: event.data })))
      })
    }

    terminate() { resources.workers.delete(this); return super.terminate() }
    postMessage(...args) {
      if (resources.paused && args[0]?.type === 'process') resources.pending.push(() => super.postMessage(...args))
      else super.postMessage(...args)
    }
  }
  window.__metadataResources = resources
  window.__resumeMetadata = () => {
    resources.paused = false
    for (const send of resources.pending.splice(0)) {
      try { send() }
      catch { /* A replaced Worker may already have terminated. */ }
    }
  }
  window.__releaseMetadataResults = () => {
    resources.holdResults = false
    for (const release of resources.results.splice(0)) release()
  }
})
const page = await context.newPage()
page.setDefaultTimeout(35_000)
page.on('pageerror', cause => report.errors.push(cause.message))
page.on('console', (message) => {
  if (message.type() === 'error') report.consoleErrors.push(message.text())
  if (message.text().includes(fixtureSecret)) report.privateConsole.push(message.text())
})
const pass = name => report.passed.push(name)

async function open(code = 'en') {
  const response = await page.goto(`${origin}/${code}/privacy-tools/document-metadata-remover`, { waitUntil: 'networkidle' })
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  assert.equal(await page.locator('h1').innerText(), documentMetadataCopy[code].tool.name)
}

async function reset() {
  const replace = page.locator('[data-metadata-replace]')
  if (await replace.count()) await replace.click()
  await page.locator('input[type=file]').waitFor({ state: 'attached' })
}

async function select(format, name) {
  await reset()
  await page.locator('input[type=file]').setInputFiles(name
    ? { name, mimeType: 'application/octet-stream', buffer: Buffer.from(fixtureBytes[format]) }
    : fixtures[format])
}

async function inspected() {
  await page.locator('[data-metadata-inspection]').waitFor()
  await page.locator('[data-metadata-processing]').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('[data-metadata-error]').count(), 0)
  assert.ok(Number(await page.locator('[data-metadata-count]').innerText()) > 0)
  assert.equal(await page.locator('[data-metadata-remove]').isEnabled(), true)
}

async function remove() {
  await inspected()
  await page.locator('[data-metadata-remove]').click()
  await page.locator('[data-metadata-result][data-verification=verified]').waitFor()
  assert.equal(await page.locator('[data-metadata-download]').isEnabled(), true)
  assert.equal(await page.locator('[data-metadata-error]').count(), 0)
  assert.equal(await page.evaluate(() => window.__metadataResources.workers.size), 0)
}

async function download(format, label) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-metadata-download]').click()])
  assert.match(download.suggestedFilename(), new RegExp(`-cleaned\\.${format}$`))
  const path = join(evidence, `${label}-${download.suggestedFilename()}`)
  await download.saveAs(path)
  const bytes = new Uint8Array(readFileSync(path))
  const after = await inspectDocument(bytes, format)
  assert.equal(after.metadata.filter(entry => entry.removable).length, 0)
  await verifyDocument(fixtureBytes[format], bytes, await inspectDocument(fixtureBytes[format], format))
  report.downloads.push({ format, path, bytes: bytes.length, metadata: after.metadata.length })
}

async function layout(code, state, width) {
  await page.setViewportSize({ width, height: 950 })
  const metrics = await page.evaluate(() => {
    const workspace = document.querySelector('[data-metadata-workspace]')
    const rect = workspace.getBoundingClientRect()
    const picker = document.querySelector('[data-metadata-entry]')?.getBoundingClientRect()
    const controls = [...workspace.querySelectorAll('button')].filter(element => element.getClientRects().length).map(element => {
      const box = element.getBoundingClientRect()
      return { x: box.x, right: box.right }
    })
    return { scrollWidth: document.documentElement.scrollWidth, x: rect.x, width: rect.width, controls, picker: picker && { x: picker.x, width: picker.width }, text: workspace.innerText }
  })
  assert.ok(metrics.scrollWidth <= width, `${code} ${state} ${width} overflow`)
  assert.ok(metrics.controls.every(control => control.x >= 0 && control.right <= width), `${code} ${state} clipped control`)
  if (metrics.picker) {
    assert.ok(metrics.picker.width <= 960)
    assert.ok(Math.abs(metrics.picker.x - (width - metrics.picker.width) / 2) < 2)
  }
  assert.doesNotMatch(metrics.text, /pages\.documentMetadata|common\.\w+/)
  report.layouts.push({ code, state, width, scrollWidth: metrics.scrollWidth })
  await page.screenshot({ path: join(evidence, `${code}-${state}-${width}.png`), fullPage: true })
}

try {
  await open()
  for (const format of ['pdf', 'docx', 'xlsx', 'pptx']) {
    await select(format)
    await remove()
    await download(format, 'flow')
    pass(`${format} actual Worker inspection, removal, verification and reparsed download`)
  }
  await select('pdf')
  await remove()
  await select('pdf')
  await inspected()
  assert.equal(await page.locator('[data-metadata-result]').count(), 0)
  pass('same file reselection clears earlier output')

  // Hold Worker requests deterministically while cancellation/replacement and processing layouts are checked.
  await reset()
  await page.evaluate(() => { window.__metadataResources.paused = true })
  await select('pdf')
  await page.locator('[data-metadata-processing]').waitFor()
  await page.locator('[data-metadata-cancel]').click()
  await page.getByText(documentMetadataCopy.en.ui.errors.cancelled, { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => window.__metadataResources.workers.size), 0)
  await select('docx')
  await page.evaluate(() => window.__resumeMetadata())
  await inspected()
  assert.match(await page.locator('[data-metadata-file]').innerText(), /DOCX/)
  assert.equal(await page.locator('[data-metadata-result]').count(), 0)
  pass('cancel and replacement suppress stale PDF results')
  await remove()
  await page.locator('[data-metadata-download]').click()
  await reset()
  assert.equal(await page.evaluate(() => window.__metadataResources.urls.size), 0)
  pass('replacement releases download object URLs')

  await page.locator('input[type=file]').setInputFiles({ name: 'private-document-metadata-corrupt.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 invalid') })
  await page.locator('[data-metadata-error]').waitFor()
  await page.locator('[data-metadata-retry]').click()
  await page.locator('[data-metadata-processing]').waitFor({ state: 'hidden' })
  await page.locator('[data-metadata-error]').waitFor()
  await select('xlsx')
  await remove()
  pass('corrupt PDF retry and recovery with another format')
  await reset()
  await page.locator('input[type=file]').setInputFiles({ name: 'private-document-metadata-empty.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) })
  await page.getByText(documentMetadataCopy.en.ui.errors.empty, { exact: true }).waitFor()
  await reset()
  await page.locator('input[type=file]').setInputFiles({ name: 'private-document-metadata-large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) })
  await page.getByText(documentMetadataCopy.en.ui.errors.tooLarge, { exact: true }).waitFor()
  await reset()
  await page.locator('.file-picker').evaluate((element, data) => {
    const transfer = new DataTransfer()
    for (const name of ['one', 'two']) transfer.items.add(new File([new Uint8Array(data)], `private-document-metadata-${name}.docx`))
    element.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
  }, [...fixtureBytes.docx])
  await page.getByText(documentMetadataCopy.en.ui.errors.oneFile, { exact: true }).waitFor()
  await page.locator('.file-picker').evaluate((element, data) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(data)], 'private-document-metadata-drop.docx'))
    element.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
  }, [...fixtureBytes.docx])
  await remove()
  pass('empty and oversized files, single-file enforcement, drag and drop and recovery')
  await reset()
  const hostile = await fixturePdf({ xmp: fixtureXmp.replaceAll(fixtureSecret, '&lt;img src=x onerror=alert(1)&gt;') })
  await page.locator('input[type=file]').setInputFiles({ name: 'private-document-metadata-hostile.pdf', mimeType: 'application/pdf', buffer: Buffer.from(hostile) })
  await inspected()
  assert.equal(await page.locator('[data-metadata-workspace] img').count(), 0)
  assert.ok((await page.locator('[data-metadata-inspection]').innerText()).includes('<img src=x onerror=alert(1)>'))
  pass('metadata with HTML markup renders as inert text')

  for (const { code } of supportedLocales) {
    await open(code)
    const copy = documentMetadataCopy[code]
    for (const width of [1440, 768, 390, 320]) await layout(code, 'idle', width)
    await page.locator('input[type=file]').setInputFiles({ name: 'private-document-metadata-error.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7 invalid') })
    await page.getByText(copy.ui.errors.invalidPdf, { exact: true }).waitFor()
    for (const width of [1440, 768, 390, 320]) await layout(code, 'error', width)
    await reset()
    await page.evaluate(() => { window.__metadataResources.paused = true })
    await select('pdf', `${'private-document-metadata-长文件名-'.repeat(6)}.pdf`)
    await page.getByText(copy.ui.inspecting, { exact: true }).waitFor()
    for (const width of [1440, 768, 390, 320]) await layout(code, 'inspecting', width)
    await page.evaluate(() => window.__resumeMetadata())
    await inspected()
    await page.evaluate(() => { window.__metadataResources.paused = true })
    await page.locator('[data-metadata-remove]').click()
    await page.getByText(copy.ui.removing, { exact: true }).waitFor()
    for (const width of [1440, 768, 390, 320]) await layout(code, 'removing', width)
    await page.evaluate(() => {
      window.__metadataResources.holdResults = true
      window.__resumeMetadata()
    })
    await page.getByText(copy.ui.verifying, { exact: true }).waitFor()
    for (const width of [1440, 768, 390, 320]) await layout(code, 'verifying', width)
    await page.evaluate(() => window.__releaseMetadataResults())
    await page.locator('[data-metadata-result][data-verification=verified]').waitFor()
    await page.getByText(copy.ui.verified, { exact: true }).waitFor()
    for (const width of [1440, 768, 390, 320]) await layout(code, 'verified', width)
    await download('pdf', code)
    pass(`${code} initial, error, inspecting, removing, verifying and verified states at all four viewport widths`)
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const { code, name } of supportedLocales) {
    await page.locator('header button[aria-haspopup=menu]').last().click()
    await page.getByRole('menuitem', { name, exact: true }).click()
    await page.waitForURL(`${origin}/${code}/privacy-tools/document-metadata-remover`)
    assert.equal(await page.locator('h1').innerText(), documentMetadataCopy[code].tool.name)
  }
  pass('all five language switches preserve the tool route')
  await open('en')
  await select('pptx')
  await remove()
  await page.locator('[data-metadata-download]').click()
  await page.locator('.tool-page-breadcrumb a').click()
  await page.waitForURL(`${origin}/en/privacy-tools`)
  assert.equal(await page.evaluate(() => window.__metadataResources.workers.size), 0)
  assert.equal(await page.evaluate(() => window.__metadataResources.urls.size), 0)
  pass('navigation releases Workers and download URLs')
  assert.deepEqual(report.privateRequests, [])
  assert.deepEqual(report.mutations, [])
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.privateConsole, [])
  pass('no document upload, metadata console leak or page error')
}
catch (cause) {
  report.errors.push(cause instanceof Error ? cause.message : String(cause))
  throw cause
}
finally {
  writeFileSync(join(evidence, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
}
console.log(`Document metadata checks passed. ${report.passed.length} cases and ${report.layouts.length} responsive states.`)
