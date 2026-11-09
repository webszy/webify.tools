import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { encode, decode } from 'fast-png'
import { blackAndWhiteCopy } from '../app/i18n/black-and-white.ts'
import { supportedLocales } from '../app/config/locales.ts'

const origin = process.argv[2] ?? 'http://localhost:3001'
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-black-white-evidence')
const directory = mkdtempSync(join(tmpdir(), 'webify-black-white-fixtures-'))
mkdirSync(evidence, { recursive: true })
const report = { origin, browser: 'Google Chrome', cases: [], responsive: [], downloads: [], screenshots: [], errors: [], consoleErrors: [], privateRequests: [], mutations: [], externalRequests: [], failedRequests: [], httpErrors: [], environmentIssues: [] }
const save = (name, bytes) => {
  const path = join(directory, name)
  writeFileSync(path, bytes)
  return path
}
function png(width, height) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const position = (y * width + x) * 4
      const band = Math.floor(x * 4 / width)
      const color = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [y % 256, y % 256, y % 256]][band]
      data.set([...color, x < 4 ? 0 : x < 8 ? 128 : 255], position)
    }
  }
  return Buffer.from(encode({ width, height, channels: 4, data }))
}
const original = png(96, 64)
const hugeHeader = Buffer.from(original)
hugeHeader.writeUInt32BE(100_000, 16)
const corrupt = Buffer.from(original)
corrupt[corrupt.indexOf('IDAT') + 4] = 0
const fixtures = {
  png: save('private-black-white.png', original),
  large: save('private-black-white-original.png', png(1600, 900)),
  cancel: save('private-black-white-cancel.png', png(2400, 1600)),
  huge: save('private-black-white-huge.png', hugeHeader),
  corrupt: save('private-black-white-corrupt.png', corrupt),
  forged: save('private-black-white-forged.png', Buffer.from('<svg onload="alert(1)"></svg>')),
}
const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: !process.argv.includes('--headed'),
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
// Block optional third-party page assets while recording every attempted request.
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
  if (/private-black-white/.test(item.url + (item.body ?? ''))) report.privateRequests.push(item)
  if (!['GET', 'HEAD'].includes(item.method)) report.mutations.push(item)
})
await context.addInitScript(() => {
  const urls = new Set()
  const workers = new Set()
  const create = URL.createObjectURL.bind(URL)
  const revoke = URL.revokeObjectURL.bind(URL)
  const NativeWorker = Worker
  URL.createObjectURL = (blob) => {
    const url = create(blob)
    urls.add(url)
    return url
  }
  URL.revokeObjectURL = (url) => { urls.delete(url); revoke(url) }
  window.Worker = class extends NativeWorker {
    constructor(...args) { super(...args); workers.add(this) }
    terminate() { workers.delete(this); return super.terminate() }
    postMessage(...args) {
      if (window.__blackWhiteResources.paused && args[0]?.type === 'process') {
        window.__blackWhiteResources.pending.push(() => super.postMessage(...args))
      }
      else super.postMessage(...args)
    }
  }
  window.__blackWhiteResources = {
    urls, workers, paused: false, pending: [],
    resume() {
      this.paused = false
      for (const send of this.pending.splice(0)) send()
    },
  }
})
const page = await context.newPage()
page.setDefaultTimeout(30_000)
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') report.consoleErrors.push({ text: message.text(), url: message.location().url })
})
page.on('requestfailed', (request) => {
  if (request.failure()?.errorText !== 'net::ERR_ABORTED') report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText })
})
page.on('response', (response) => {
  if (response.status() >= 400) report.httpErrors.push({ url: response.url(), status: response.status() })
})
const pass = (name) => { report.cases.push(name); console.log(`PASS ${name}`) }
const downloadButton = () => page.locator('.bw-download')
const outputImage = () => page.locator('.transform-panel').nth(1).locator('img')
async function open(code = 'en') {
  const response = await page.goto(`${origin}/${code}/make-picture-black-and-white`, { waitUntil: 'networkidle' })
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  assert.equal(await page.locator('h1').innerText(), blackAndWhiteCopy[code].tool.content.heading)
}
async function reset() {
  if (await page.locator('.tool-page-file-action').count()) await page.locator('.tool-page-file-action').click()
  await page.locator('input[type=file]').waitFor({ state: 'attached' })
}
async function choose(path) {
  await reset()
  await page.locator('input[type=file]').setInputFiles(path)
}
async function ready() {
  await page.waitForFunction(() => document.querySelector('.bw-tool')?.getAttribute('data-busy') === 'false')
  assert.equal(await page.locator('.tool-page-error').count(), 0)
  assert.equal(await downloadButton().isEnabled(), true)
  await outputImage().waitFor()
  await page.waitForFunction(() => document.querySelectorAll('.transform-panel img').length === 2 && [...document.querySelectorAll('.transform-panel img')].every(image => image.complete && image.naturalWidth > 0))
  assert.equal(await page.evaluate(() => window.__blackWhiteResources.workers.size), 0)
}
async function format(value) {
  await page.locator(`input[name=bw-format][value="image/${value}"]`).check({ force: true })
  await ready()
}
async function threshold(value) {
  await page.locator('input[type=range]').fill(String(value))
  await ready()
}
async function download(name) {
  const [item] = await Promise.all([page.waitForEvent('download'), downloadButton().click()])
  const path = join(evidence, `${name}-${item.suggestedFilename()}`)
  await item.saveAs(path)
  const bytes = readFileSync(path)
  const decoded = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(data)]))
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const drawing = canvas.getContext('2d')
    drawing.drawImage(bitmap, 0, 0)
    const pixels = drawing.getImageData(0, 0, canvas.width, canvas.height).data
    const samples = [0, 5, 12, 36, 60].map(x => [...pixels.slice(x * 4, x * 4 + 4)])
    const dimensions = { width: bitmap.width, height: bitmap.height, samples }
    bitmap.close()
    canvas.width = 0
    canvas.height = 0
    return dimensions
  }, [...bytes])
  report.downloads.push({ path, name: item.suggestedFilename(), bytes: bytes.length, ...decoded })
  return { bytes, ...decoded }
}
async function screenshot(name) {
  const path = join(evidence, name)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path, fullPage: true })
  report.screenshots.push(path)
}
async function layout(code, state, width) {
  await page.setViewportSize({ width, height: 950 })
  const metrics = await page.evaluate(() => {
    const root = document.querySelector('.tool-page')
    const box = root.getBoundingClientRect()
    const controls = [...root.querySelectorAll('button, input[type=range], .tool-page-segments, .bw-entry')].filter(element => element.getClientRects().length).map((element) => {
      const rect = element.getBoundingClientRect()
      return { x: rect.x, right: rect.right, width: rect.width }
    })
    return { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, page: { x: box.x, width: box.width }, controls, text: root.innerText }
  })
  assert.ok(metrics.scrollWidth <= width, `${code} ${state} ${width} overflow`)
  assert.ok(metrics.page.width <= 960)
  assert.ok(Math.abs(metrics.page.x - (width - metrics.page.width) / 2) < 2)
  assert.ok(metrics.controls.every(control => control.x >= 0 && control.right <= width), `${code} ${state} ${width} clipped control`)
  assert.doesNotMatch(metrics.text, /pages\.blackWhite|tools\.make-picture|common\.\w+/)
  report.responsive.push({ code, state, width, scrollWidth: metrics.scrollWidth })
}

try {
  await open()
  // Encode real JPEG and WebP fixtures in the browser, without remote fixtures.
  const encoded = await page.evaluate(async (data) => {
    const image = await createImageBitmap(new Blob([new Uint8Array(data)], { type: 'image/png' }))
    const canvas = new OffscreenCanvas(image.width, image.height)
    const drawing = canvas.getContext('2d')
    drawing.fillStyle = 'white'
    drawing.fillRect(0, 0, image.width, image.height)
    drawing.drawImage(image, 0, 0)
    const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 1 })
    drawing.clearRect(0, 0, image.width, image.height)
    drawing.drawImage(image, 0, 0)
    const webp = await canvas.convertToBlob({ type: 'image/webp', quality: 1 })
    image.close()
    canvas.width = 0
    canvas.height = 0
    return { jpeg: [...new Uint8Array(await jpeg.arrayBuffer())], webp: [...new Uint8Array(await webp.arrayBuffer())] }
  }, [...original])
  fixtures.jpeg = save('private-black-white.jpg', Buffer.from(encoded.jpeg))
  fixtures.webp = save('private-black-white.webp', Buffer.from(encoded.webp))
  const jpeg = Buffer.from(encoded.jpeg)
  const exif = Buffer.from('45786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  const app1 = Buffer.alloc(exif.length + 4)
  app1.set([255, 225])
  app1.writeUInt16BE(exif.length + 2, 2)
  app1.set(exif, 4)
  fixtures.oriented = save('private-black-white-oriented.jpg', Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)]))

  for (const kind of ['jpeg', 'png', 'webp']) {
    await choose(fixtures[kind])
    await ready()
    const result = await download(`${kind}-gray`)
    assert.equal(result.width, 96)
    assert.equal(result.height, 64)
    const decoded = decode(result.bytes)
    for (let offset = 0; offset < decoded.data.length; offset += decoded.channels) {
      assert.equal(decoded.data[offset], decoded.data[offset + 1])
      assert.equal(decoded.data[offset], decoded.data[offset + 2])
    }
    assert.match(report.downloads.at(-1).name, /-black-and-white\.png$/)
    pass(`${kind} to grayscale at original dimensions with an openable PNG`)
    if (kind !== 'jpeg') {
      assert.equal(result.samples[0][3], 0)
      assert.equal(result.samples[1][3], 128)
      pass(`${kind} alpha survives grayscale and PNG export`)
    }
  }
  await choose(fixtures.jpeg)
  await ready()
  await page.locator('input[name=bw-mode][value=binary]').check({ force: true })
  await ready()
  let previousBlack = -1
  for (const value of [0, 64, 128, 220, 255]) {
    await threshold(value)
    const result = decode((await download(`threshold-${value}`)).bytes)
    let black = 0
    for (let offset = 0; offset < result.data.length; offset += result.channels) {
      assert.ok(result.data[offset] === 0 || result.data[offset] === 255)
      assert.equal(result.data[offset], result.data[offset + 1])
      assert.equal(result.data[offset], result.data[offset + 2])
      if (result.data[offset] === 0) black++
    }
    assert.ok(black >= previousBlack)
    previousBlack = black
  }
  pass('JPEG to pure black and white with five threshold values and exact binary PNG pixels')

  await choose(fixtures.png)
  await ready()
  await page.locator('input[name=bw-mode][value=binary]').check({ force: true })
  await ready()
  const binary = await download('transparent-binary')
  assert.equal(binary.samples[0][3], 0)
  assert.equal(binary.samples[1][3], 128)
  pass('binary conversion preserves fully and partly transparent alpha')
  await format('jpeg')
  const white = await download('white-jpeg')
  assert.deepEqual([...white.bytes.subarray(0, 2)], [255, 216])
  assert.ok(white.samples[0].slice(0, 3).every(value => value >= 253))
  assert.equal(white.samples[0][3], 255)
  pass('JPEG MIME, extension and white transparency composite')
  await format('webp')
  const webp = await download('alpha-webp')
  assert.equal(webp.bytes.toString('ascii', 8, 12), 'WEBP')
  assert.equal(webp.samples[0][3], 0)
  assert.equal(webp.samples[1][3], 128)
  pass('WebP MIME, extension, decodability and alpha')

  await choose(fixtures.large)
  await ready()
  await format('png')
  assert.equal(await outputImage().evaluate(image => image.naturalWidth), 1200)
  const full = await download('full-resolution')
  assert.equal(full.width, 1600)
  assert.equal(full.height, 900)
  pass('1200px preview exports the original 1600 by 900 pixels')
  await choose(fixtures.oriented)
  await ready()
  const oriented = await download('orientation')
  assert.equal(oriented.width, 64)
  assert.equal(oriented.height, 96)
  pass('EXIF orientation is applied to preview and export dimensions')

  await page.locator('.bw-compare button').first().click()
  assert.equal(await outputImage().getAttribute('src'), await page.locator('.transform-panel').first().locator('img').getAttribute('src'))
  await page.locator('.bw-compare button').last().click()
  await page.locator('.tool-page-zoom').last().click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  pass('Before and After, fullscreen comparison, keyboard navigation and Escape')

  for (const name of ['forged', 'corrupt', 'huge']) {
    await choose(fixtures[name])
    await page.locator('.tool-page-error').waitFor()
    assert.equal(await page.locator('input[type=file]').count(), 1)
    pass(`reject ${name} and restore the picker`)
  }
  await page.locator('input[type=file]').setInputFiles({ name: 'private-black-white-too-large.png', mimeType: 'image/png', buffer: Buffer.alloc(25 * 1024 * 1024 + 1) })
  await page.getByText(blackAndWhiteCopy.en.ui.tooLarge, { exact: true }).waitFor()
  pass('25 MiB file limit before decode')
  await page.locator('.file-picker').evaluate((element, data) => {
    const transfer = new DataTransfer()
    for (const name of ['one', 'two']) transfer.items.add(new File([new Uint8Array(data)], `private-black-white-${name}.png`, { type: 'image/png' }))
    element.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
  }, [...original])
  await page.getByText(blackAndWhiteCopy.en.ui.one, { exact: true }).waitFor()
  await page.locator('.file-picker').evaluate((element, data) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(data)], 'private-black-white-drop.png', { type: 'image/png' }))
    element.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true }))
  }, [...original])
  await ready()
  pass('drag and drop, multi-file rejection and recovery')
  await choose(fixtures.png)
  await ready()
  await choose(fixtures.png)
  await ready()
  await page.locator('input[name=bw-mode][value=binary]').check({ force: true })
  await page.locator('input[type=range]').fill('25')
  await page.locator('input[type=range]').fill('240')
  await ready()
  const last = decode((await download('latest-threshold')).bytes)
  assert.equal(last.data[12 * last.channels], 0)
  await page.locator('input[name=bw-mode][value=grayscale]').check({ force: true })
  await ready()
  const gray = await download('back-to-gray')
  assert.deepEqual(gray.samples[2].slice(0, 3), [127, 127, 127])
  pass('same-file reselection, rapid threshold changes and mode switching')

  await choose(fixtures.cancel)
  await ready()
  await downloadButton().click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByText(blackAndWhiteCopy.en.ui.cancelled, { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => window.__blackWhiteResources.workers.size), 0)
  await reset()
  assert.equal(await page.evaluate(() => window.__blackWhiteResources.urls.size), 0)
  pass('cancel export and replace release Workers and object URLs')

  for (const { code } of supportedLocales) {
    await open(code)
    const copy = blackAndWhiteCopy[code]
    for (const width of [1440, 768, 390, 320]) await layout(code, 'idle', width)
    await screenshot(`${code}-idle-320.png`)
    await choose(fixtures.corrupt)
    await page.getByText(copy.ui.invalid, { exact: true }).waitFor()
    for (const width of [1440, 768, 390, 320]) await layout(code, 'error', width)
    await screenshot(`${code}-error-320.png`)
    await page.evaluate(() => { window.__blackWhiteResources.paused = true })
    await page.locator('input[type=file]').setInputFiles({ name: `${'private-black-white-长文件名-'.repeat(8)}.png`, mimeType: 'image/png', buffer: original })
    await page.locator('.transform-layout').waitFor()
    for (const width of [1440, 768, 390, 320]) await layout(code, 'processing', width)
    await screenshot(`${code}-processing-320.png`)
    await page.evaluate(() => window.__blackWhiteResources.resume())
    await ready()
    await page.locator('input[name=bw-mode][value=binary]').check({ force: true })
    await ready()
    assert.equal(await page.locator('input[type=range]').getAttribute('min'), '0')
    assert.equal(await page.locator('input[type=range]').getAttribute('max'), '255')
    for (const width of [1440, 768, 390, 320]) {
      await layout(code, 'success', width)
      await screenshot(`${code}-success-${width}.png`)
    }
    await page.locator('.tool-page-zoom').last().click()
    await page.getByRole('dialog').waitFor()
    await screenshot(`${code}-preview-320.png`)
    await page.keyboard.press('Escape')
    const localizedDownload = await download(`${code}-mobile`)
    assert.equal(localizedDownload.width, 96)
    pass(`${code} idle, processing, success, error, comparison and four viewports`)
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const { code, name } of supportedLocales) {
    await page.locator('header button[aria-haspopup="menu"]').last().click()
    await page.getByRole('menuitem', { name, exact: true }).click()
    await page.waitForURL(`${origin}/${code}/make-picture-black-and-white`)
    assert.equal(await page.locator('h1').innerText(), blackAndWhiteCopy[code].tool.content.heading)
  }
  pass('all five header language switches preserve the tool route')
  await open()
  await choose(fixtures.png)
  await ready()
  await page.locator('.tool-page-breadcrumb a').click()
  await page.waitForURL(`${origin}/en/image-tools`)
  assert.equal(await page.evaluate(() => window.__blackWhiteResources.urls.size), 0)
  assert.equal(await page.evaluate(() => window.__blackWhiteResources.workers.size), 0)
  assert.ok(await page.locator('a[href="/en/make-picture-black-and-white"]').count())
  pass('category discovery and unmount resource cleanup')
  await page.goto(origin, { waitUntil: 'networkidle' })
  assert.ok(await page.locator('.tools-home a[href="/en/make-picture-black-and-white"]').count())
  await page.locator('.home-filters button').filter({ hasText: /^Image$/ }).click()
  assert.ok(await page.locator('.tools-home a[href="/en/make-picture-black-and-white"]').count())
  await page.keyboard.press('Meta+k')
  await page.locator('.dockbar-search input').fill('make picture black and white')
  await page.locator('.dockbar-launcher a[href="/en/make-picture-black-and-white"]').waitFor()
  pass('homepage, Image filter and command search discovery')

  const fallback = await browser.newContext({ viewport: { width: 390, height: 900 }, acceptDownloads: true })
  await fallback.addInitScript(() => {
    window.Worker = undefined
    const native = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (window.__failEncode) callback(null)
      else native.call(this, callback, type === 'image/webp' ? 'image/png' : type, quality)
    }
  })
  const fallbackPage = await fallback.newPage()
  await fallbackPage.goto(`${origin}/en/make-picture-black-and-white`, { waitUntil: 'networkidle' })
  await fallbackPage.evaluate(() => { window.__failEncode = true })
  await fallbackPage.locator('input[type=file]').setInputFiles(fixtures.png)
  await fallbackPage.getByText(blackAndWhiteCopy.en.ui.encode, { exact: true }).waitFor()
  await fallbackPage.evaluate(() => { window.__failEncode = false })
  await fallbackPage.locator('input[type=file]').setInputFiles(fixtures.png)
  await fallbackPage.locator('.bw-download:not(:disabled)').waitFor()
  assert.equal(await fallbackPage.locator('input[name=bw-format][value="image/webp"]').count(), 0)
  const [fallbackDownload] = await Promise.all([fallbackPage.waitForEvent('download'), fallbackPage.locator('.bw-download').click()])
  await fallbackDownload.saveAs(join(evidence, 'fallback.png'))
  assert.equal(decode(readFileSync(join(evidence, 'fallback.png'))).width, 96)
  await fallback.close()
  pass('Canvas fallback, encoding failure recovery and unsupported WebP hidden')

  assert.deepEqual(report.privateRequests, [])
  assert.deepEqual(report.mutations, [])
  assert.deepEqual(report.errors, [])
  const statisticsUnavailable = item => item.status === 503 && new URL(item.url).pathname === '/api/tool-stats'
  report.environmentIssues = report.httpErrors.filter(statisticsUnavailable)
  assert.deepEqual(report.consoleErrors.filter(item => !item.url.includes('/api/tool-stats')), [])
  assert.deepEqual(report.httpErrors.filter(item => !statisticsUnavailable(item)), [])
  assert.deepEqual(report.failedRequests, [])
  pass('no image uploads or file metadata leaks, and no conversion console or request errors')
}
finally {
  writeFileSync(join(evidence, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
}
console.log(`Black and white Chrome checks passed. ${report.cases.length} cases and ${report.responsive.length} responsive states.`)
