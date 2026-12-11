import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { encode, decode } from 'fast-png'
import { pngCrc32 } from '../app/processing/png/crc.ts'
import { pngdeerCopy } from '../app/i18n/pngdeer.ts'
import { supportedLocales } from '../app/config/locales.ts'

const origin = process.argv[2] ?? 'http://localhost:3001'
const evidence = process.argv[3] ?? mkdtempSync(join(tmpdir(), 'webify-slimdeer-audit-'))
const directory = mkdtempSync(join(tmpdir(), 'webify-pngdeer-'))
mkdirSync(evidence, { recursive: true })
const report = { requestCount: 0, privateRequests: [], abortedRequests: 0, httpErrors: [], origin, browser: 'Google Chrome', cases: [], downloads: [], responsive: [], errors: [], consoleErrors: [], failedRequests: [], requests: [], externalRequests: [], screenshots: [], fixtures: directory }
const save = (name, bytes) => { const path = join(directory, name); writeFileSync(path, bytes); return path }
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
function chunk(type, bytes) {
  const result = Buffer.alloc(bytes.length + 12)
  result.writeUInt32BE(bytes.length); result.write(type, 4); result.set(bytes, 8)
  result.writeUInt32BE(pngCrc32(result.subarray(4, -4)), result.length - 4)
  return result
}
function ihdr(w, h) { const bytes = Buffer.alloc(13); bytes.writeUInt32BE(w); bytes.writeUInt32BE(h, 4); bytes[8] = 8; bytes[9] = 6; return chunk('IHDR', bytes) }
function apng(frameCount = 3) {
  const w = 64, h = 48, chunks = [signature, ihdr(w, h)]
  const animation = Buffer.alloc(8); animation.writeUInt32BE(frameCount); chunks.push(chunk('acTL', animation))
  let sequence = 0
  for (let f = 0; f < Math.min(frameCount, 3); f++) {
    const frame = Buffer.alloc(26); frame.writeUInt32BE(sequence++); frame.writeUInt32BE(w, 4); frame.writeUInt32BE(h, 8)
    frame.writeUInt16BE(f + 1, 20); frame.writeUInt16BE(10, 22); frame[24] = f === 1 ? 1 : 0
    chunks.push(chunk('fcTL', frame))
    const raw = Buffer.alloc((w * 4 + 1) * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * (w * 4 + 1) + 1 + x * 4
      raw.set([f === 0 ? 230 : x * 3, f === 1 ? 230 : y * 4, f === 2 ? 230 : 20, x < 8 ? 0 : 255], i)
    }
    const compressed = deflateSync(raw, { level: 0 })
    if (!f) chunks.push(chunk('IDAT', compressed))
    else { const seq = Buffer.alloc(4); seq.writeUInt32BE(sequence++); chunks.push(chunk('fdAT', Buffer.concat([seq, compressed]))) }
  }
  chunks.push(chunk('IEND', Buffer.alloc(0)))
  return Buffer.concat(chunks)
}
function image(width, height, channels = 4) {
  const data = new Uint8Array(width * height * channels)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * channels
    data.set(channels === 4 ? [Math.round(255 * x / width), Math.round(255 * y / height), (x + y) % 256, x < width / 8 ? 0 : 255] : [x % 256, y % 256, (x + y) % 256], i)
  }
  return encode({ width, height, channels, data })
}
function animationInfo(bytes) {
  const chunks = []; for (let p = 8; p < bytes.length;) { const size = bytes.readUInt32BE(p); const type = bytes.toString('ascii', p + 4, p + 8); chunks.push({ type, data: bytes.subarray(p + 8, p + 8 + size) }); p += size + 12 }
  return { frames: chunks.find(c => c.type === 'acTL')?.data.readUInt32BE(0), plays: chunks.find(c => c.type === 'acTL')?.data.readUInt32BE(4), controls: chunks.filter(c => c.type === 'fcTL').map(c => ({ width: c.data.readUInt32BE(4), height: c.data.readUInt32BE(8), delayNum: c.data.readUInt16BE(20), delayDen: c.data.readUInt16BE(22), dispose: c.data[24], blend: c.data[25] })) }
}
const png = image(192, 128)
const fixtures = {
  png: save('private-pngdeer-gradient.png', png),
  tiny: save('private-pngdeer-tiny.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')),
  large: save('private-pngdeer-cancel.png', image(1200, 900)),
  apng: save('private-pngdeer-animation.apng', apng()),
  frameBudget: save('private-pngdeer-frame-budget.png', apng(2000)),
  corrupt: save('private-pngdeer-corrupt.png', Buffer.concat([png.subarray(0, 40), Buffer.from('broken')])),
  fake: save('private-pngdeer-forged.png', Buffer.from('<svg onload="alert(1)"></svg>')),
  huge: save('private-pngdeer-huge.png', Buffer.concat([signature, ihdr(8193, 1), chunk('IDAT', Buffer.from([1])), chunk('IEND', Buffer.alloc(0))])),
  tooManyPixels: save('private-pngdeer-pixels.png', Buffer.concat([signature, ihdr(3000, 3000), chunk('IDAT', Buffer.from([1])), chunk('IEND', Buffer.alloc(0))])),
  tooManyBytes: save('private-pngdeer-bytes.png', Buffer.alloc(10 * 1024 * 1024 + 1)),
}
const jpeg = join(directory, 'private-pngdeer-baseline.jpg')
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', fixtures.png, '-q:v', '1', jpeg])
fixtures.jpeg = jpeg
// ImageIO creates real baseline/progressive, grayscale and CMYK JPEGs locally.
execFileSync('swift', ['-module-cache-path', join(tmpdir(), 'pngdeer-swift-cache'), 'scripts/fixtures/pngdeer-jpegs.swift', directory])
for (const name of ['rgb', 'progressive', 'gray', 'cmyk']) fixtures[name] = join(directory, `${name}.jpg`)

const rgb = readFileSync(fixtures.rgb)
const exif = Buffer.from('45786966000049492a0008000000010012010300010000000600000000000000', 'hex')
const app1 = Buffer.alloc(exif.length + 4); app1[0] = 255; app1[1] = 225; app1.writeUInt16BE(exif.length + 2, 2); app1.set(exif, 4)
fixtures.oriented = save('private-pngdeer-oriented.jpg', Buffer.concat([rgb.subarray(0, 2), app1, rgb.subarray(2)]))
fixtures.badJpeg = save('private-pngdeer-bad.jpg', Buffer.from([255,216,255,192,0,17,8,0,32,0,64,3,1,17,0]))
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: !process.argv.includes('--headed') })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
await context.route('**/*', async route => {
  const request = route.request(), url = new URL(request.url())
  if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) {
    report.externalRequests.push({ url: request.url(), method: request.method(), body: request.postData() })
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  }
  else await route.continue()
})
const page = await context.newPage()
page.setDefaultTimeout(20000)
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })
page.on('requestfailed', request => {
  if (request.failure()?.errorText === 'net::ERR_ABORTED' && request.url().includes('/_nuxt/')) report.abortedRequests++
  else report.failedRequests.push({ url: request.url(), reason: request.failure()?.errorText })
})
page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ url: response.url(), status: response.status() }) })
context.on('request', request => {
  report.requestCount++
  const item = { url: request.url(), method: request.method(), body: request.postData() }
  if (/private-pngdeer|private-unsupported/.test(item.url + (item.body ?? ''))) report.privateRequests.push(item)
  if (!item.url.includes('/_nuxt/') || /pngdeer.*worker/.test(item.url)) report.requests.push(item)
})
await page.addInitScript(() => {
  const urls = new Set(), workers = new Set()
  const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL), NativeWorker = Worker
  URL.createObjectURL = blob => { const url = create(blob); urls.add(url); return url }
  URL.revokeObjectURL = url => { urls.delete(url); revoke(url) }
  window.Worker = class extends NativeWorker {
    constructor(...args) { super(...args); workers.add(this) }
    terminate() { workers.delete(this); return super.terminate() }
  }
  window.__pngdeer = { urls, workers }
})
const toolPath = '/image-tools/compress-images-with-slimdeer'
const passCase = name => { report.cases.push(name); console.log(`PASS ${name}`) }
const primary = () => page.locator('form .tool-page-button-primary')
const output = () => page.locator('.transform-panel').nth(1)
async function open(code = 'en') {
  const response = await page.goto(`${origin}/${code}${toolPath}`, { waitUntil: 'networkidle' })
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  assert.equal(await page.locator('h1').innerText(), pngdeerCopy[code].tool.name)
}
async function reset() {
  if (await page.locator('.tool-page-file-action').count()) await page.locator('.tool-page-file-action').click()
  await page.locator('input[type=file]').waitFor({ state: 'attached' })
}
async function choose(path) { await reset(); await page.locator('input[type=file]').setInputFiles(path); await page.waitForFunction(() => Boolean(document.querySelector('form button[type=submit]:not(:disabled)')) || Boolean(document.querySelector('.tool-page-error'))) }
async function compress(code = 'en') {
  await primary().click()
  await page.waitForFunction(() => Boolean(document.querySelector('.transform-panel:nth-of-type(2) .tool-page-zoom')) || Boolean(document.querySelector('.tool-page-error')), undefined, { timeout: 180000 })
  assert.equal(await page.locator('.tool-page-error').count(), 0, (await page.locator('.tool-page-error').allTextContents()).join('; '))
  assert.ok([pngdeerCopy[code].ui.done, pngdeerCopy[code].ui.kept].includes(await page.locator('.tool-page-status').innerText()))
  assert.equal(await page.evaluate(() => window.__pngdeer.workers.size), 0)
}
async function download(tag, code = 'en') {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.tool-page-actions').getByRole('button', { name: code === 'en' ? 'Download' : undefined, exact: true }).click()])
  const path = join(evidence, `${tag}-${download.suggestedFilename()}`)
  await download.saveAs(path)
  const bytes = readFileSync(path)
  const preview = await output().locator('img').evaluate(async img => {
    const response = await fetch(img.src), blob = await response.blob()
    const image = new Image(); image.src = img.src; await image.decode()
    return { size: blob.size, type: blob.type, width: image.naturalWidth, height: image.naturalHeight, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) }
  })
  assert.deepEqual(bytes, Buffer.from(preview.bytes)); delete preview.bytes
  report.downloads.push({ tag, name: download.suggestedFilename(), size: bytes.length, preview })
  return { bytes, preview, name: download.suggestedFilename() }
}
async function screenshot(name) { if (!await page.getByRole('dialog').count()) await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: join(evidence, name), fullPage: !await page.getByRole('dialog').count(), animations: 'disabled' }); report.screenshots.push(name) }
async function layout(code, state, width) {
  await page.setViewportSize({ width, height: width < 640 ? 844 : 1000 })
  const data = await page.evaluate(() => {
    const container = document.querySelector('.tool-page').getBoundingClientRect()
    const controls = [...document.querySelectorAll('form .tool-page-button,.tool-page-file-action')].map(el => { const r = el.getBoundingClientRect(); return { text: el.innerText, left: r.left, right: r.right, height: r.height } })
    return { actionDisplay: getComputedStyle(document.querySelector('.pngdeer-actions')).display, width: innerWidth, scrollWidth: document.documentElement.scrollWidth, container: { left: container.left, right: container.right, width: container.width }, controls, leakedKeys: /(?:pages\.pngdeer\.|common\.|tools\.compress-image)/.test(document.body.innerText) }
  })
  assert.ok(data.scrollWidth <= width + 1, `${code}/${state}/${width} overflow: ${JSON.stringify(data)}`)
  if (width < 768) assert.equal(data.actionDisplay, 'grid')
  assert.ok(data.container.width <= 960.5)
  assert.ok(Math.abs(data.container.left - (width - data.container.right)) <= 2)
  for (const control of data.controls) { assert.ok(control.left >= 0 && control.right <= width + 1, `${code}/${state}/${width}: ${JSON.stringify(control)}`); assert.ok(control.height >= (width < 640 ? 44 : 36)) }
  assert.equal(data.leakedKeys, false)
  report.responsive.push({ code, state, ...data })
}

async function checkStory(code, width) {
  const story = page.locator('main .tool-story')
  const { paragraphs, source } = pngdeerCopy[code].tool.story
  assert.deepEqual(await story.locator('.tool-story-body p').allTextContents(), paragraphs)
  assert.equal(await story.getByRole('link', { name: source.label }).getAttribute('href'), source.href)
  const colors = []
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    const metrics = await story.evaluate(element => ({
      background: getComputedStyle(element).backgroundColor,
      text: getComputedStyle(element.querySelector('p')).color,
      fits: element.scrollWidth <= element.clientWidth
        && [...element.querySelectorAll('p, footer, a')].every(child => child.getBoundingClientRect().right <= innerWidth + 1),
    }))
    assert.ok(metrics.fits, `${code}/${width}/${colorScheme}: story and credit fit`)
    colors.push(metrics)
    if ((code === 'en' && width === 1440) || (code === 'zh-cn' && width === 320)) {
      const name = `story-${code}-${width}-${colorScheme}.png`
      await story.screenshot({ path: join(evidence, name), animations: 'disabled', style: '.tools-layout > header, .dockbar, #nuxt-devtools-container { visibility: hidden !important; }' })
      report.screenshots.push(name)
    }
  }
  assert.notEqual(colors[0].background, colors[1].background)
  assert.notEqual(colors[0].text, colors[1].text)
  await page.emulateMedia({ colorScheme: 'light' })
}

async function preview() {
  for (const panel of [page.locator('.transform-panel').first(), output()]) {
    const trigger = panel.locator('.tool-page-zoom')
    await trigger.click(); await page.getByRole('dialog').waitFor()
    assert.equal(await page.getByRole('dialog').getAttribute('aria-modal'), 'true')
    await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.waitForFunction(() => document.activeElement?.classList.contains('tool-page-zoom'))
  }
}
try {
  await open()
  report.version = await browser.version()
  await screenshot('01-en-entry-1440.png')
  for (const [name, path, expected] of [
    ['corrupt PNG', fixtures.corrupt, 'invalid'], ['forged PNG', fixtures.fake, 'invalid'], ['bad JPEG segment', fixtures.badJpeg, 'invalid'],
    ['side limit', fixtures.huge, 'tooLarge'], ['pixel budget', fixtures.tooManyPixels, 'tooLarge'], ['byte budget', fixtures.tooManyBytes, 'tooLarge'], ['APNG frame budget', fixtures.frameBudget, 'tooLarge'],
  ]) {
    await choose(path); assert.equal(await page.locator('.tool-page-error').innerText(), pngdeerCopy.en.ui[expected]); assert.equal(await primary().isDisabled(), true)
    passCase(name)
  }
  for (const [name, mime] of [['webp', 'image/webp'], ['gif', 'image/gif'], ['heic', 'image/heic']]) {
    await reset(); await page.locator('input[type=file]').setInputFiles({ name: `private-unsupported.${name}`, mimeType: mime, buffer: Buffer.from('unsupported') })
    await page.getByText(pngdeerCopy.en.ui.invalid, { exact: true }).waitFor(); passCase(`reject ${name}`)
  }
  await reset()
  await page.locator('.file-picker').evaluate((el, data) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(data)], 'private-pngdeer-one.png', { type: 'image/png' }))
    transfer.items.add(new File([new Uint8Array(data)], 'private-pngdeer-two.png', { type: 'image/png' }))
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))
  }, Array.from(png))
  await page.getByText(pngdeerCopy.en.ui.one, { exact: true }).waitFor()
  passCase('drag-and-drop rejects multiple files')
  await page.locator('.file-picker').evaluate((el, data) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(data)], 'private-pngdeer-pasted.png', { type: 'image/png' }))
    el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }))
  }, Array.from(png))
  await page.waitForFunction(() => !document.querySelector('form button[type=submit]').disabled)
  passCase('paste selects a valid local image')
  await reset()
  const chooserPromise = page.waitForEvent('filechooser')
  await page.locator('.file-picker-well').click()
  await (await chooserPromise).setFiles(fixtures.png)
  await page.waitForFunction(() => !document.querySelector('form button[type=submit]').disabled)
  passCase('native choose-file control')
  const brokenEngine = async route => route.fulfill({ contentType: 'application/javascript', body: 'export default () => { throw new Error("Injected initialization failure") }' })
  await context.route('**/vendor/pngdeer/**/pngdeer_wasm.js', brokenEngine)
  await primary().click(); await page.getByText(pngdeerCopy.en.ui.init, { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => window.__pngdeer.workers.size), 0)
  await context.unroute('**/vendor/pngdeer/**/pngdeer_wasm.js', brokenEngine)
  await compress(); passCase('engine initialization failure and retry recovery')
  const pngResult = await download('png')
  const decoded = decode(pngResult.bytes, { checkCrc: true }); assert.equal(decoded.width, 192); assert.equal(decoded.height, 128); assert.ok(pngResult.bytes.length < png.length)
  assert.equal(pngResult.preview.type, 'image/png'); await preview(); await screenshot('02-en-png-success-1440.png')
  passCase('PNG compression, CRC, dimensions, MIME, preview/download equality, preview Escape/focus')
  await choose(fixtures.tiny); await compress(); const tiny = await download('tiny'); assert.deepEqual(tiny.bytes, readFileSync(fixtures.tiny)); assert.equal(tiny.name, 'private-pngdeer-tiny.png'); assert.equal(await page.locator('.tool-page-status').innerText(), pngdeerCopy.en.ui.kept)
  passCase('not smaller keeps exact original bytes and name')
  await choose(fixtures.png); await reset(); await choose(fixtures.png); assert.equal(await primary().isEnabled(), true); passCase('same-file reselection')
  await choose(fixtures.jpeg); await compress(); const jpg = await download('jpeg'); assert.equal(jpg.preview.type, 'image/jpeg'); assert.match(jpg.name, /\.jpg$/); assert.equal(jpg.bytes.readUInt16BE(0), 0xffd8); assert.equal(jpg.preview.width, 192); assert.equal(jpg.preview.height, 128); passCase('JPEG compression, decode, MIME and extension')
  for (const variant of ['rgb', 'progressive', 'gray']) {
    await choose(fixtures[variant]); await compress(); const result = await download(variant)
    assert.ok(result.bytes.length < readFileSync(fixtures[variant]).length, `${variant} must exercise actual JPEG compression`)
    assert.equal(result.preview.type, 'image/jpeg'); assert.equal(result.preview.width, 192); assert.equal(result.preview.height, 128)
    assert.match(result.name, /-compressed\.jpg$/)
    passCase(`${variant} JPEG: actually smaller, decodable output`)
  }
  await choose(fixtures.cmyk); assert.equal(await page.locator('.tool-page-error').innerText(), pngdeerCopy.en.ui.unsupportedJpeg); passCase('CMYK JPEG rejected before processing')
  await choose(fixtures.oriented); await compress(); const oriented = await download('oriented'); assert.ok(oriented.bytes.length < readFileSync(fixtures.oriented).length); assert.match(await output().locator('.tool-page-file-meta').first().innerText(), /128 × 192/); assert.equal(oriented.preview.width, 128); assert.equal(oriented.preview.height, 192); passCase('JPEG EXIF orientation')
  await choose(fixtures.apng); await compress(); const animated = await download('apng'); const before = animationInfo(readFileSync(fixtures.apng)), after = animationInfo(animated.bytes)
  assert.equal(after.frames, before.frames); assert.equal(after.plays, before.plays); assert.deepEqual(after.controls.map(c => [c.delayNum,c.delayDen]), before.controls.map(c => [c.delayNum,c.delayDen])); report.animation = { before, after }
  report.animation.decodedFrames = await page.evaluate(async ({ original, processed }) => {
    const read = async bytes => {
      const decoder = new ImageDecoder({ data: new Uint8Array(bytes), type: 'image/png' })
      await decoder.tracks.ready
      const frames = []
      for (let index = 0; index < decoder.tracks.selectedTrack.frameCount; index++) {
        const { image } = await decoder.decode({ frameIndex: index })
        const canvas = new OffscreenCanvas(image.displayWidth, image.displayHeight), ctx = canvas.getContext('2d')
        ctx.drawImage(image, 0, 0)
        frames.push({ duration: image.duration, transparent: ctx.getImageData(0, 0, 1, 1).data[3], color: Array.from(ctx.getImageData(16, 16, 1, 1).data) })
        image.close()
      }
      decoder.close(); return frames
    }
    return { original: await read(original), processed: await read(processed) }
  }, { original: Array.from(readFileSync(fixtures.apng)), processed: Array.from(animated.bytes) })
  const frames = report.animation.decodedFrames
  assert.equal(frames.processed.length, 3)
  for (let i = 0; i < 3; i++) { assert.equal(frames.processed[i].duration, frames.original[i].duration); assert.equal(frames.processed[i].transparent, 0); for (let c = 0; c < 4; c++) assert.ok(Math.abs(frames.processed[i].color[c] - frames.original[i].color[c]) <= 30) }
  passCase('APNG frames, timing, loop count and animated preview')
  await choose(fixtures.large); await primary().click(); await page.getByRole('button', { name: 'Cancel', exact: true }).click(); assert.equal(await page.locator('.tool-page-status').innerText(), pngdeerCopy.en.ui.cancelled); assert.equal(await page.evaluate(() => window.__pngdeer.workers.size), 0); assert.equal(await output().locator('.tool-page-zoom').count(), 0); passCase('cancel terminates worker and discards late output')
  await primary().click(); await page.locator('.tool-page-file-action').click(); assert.equal(await output().locator('.tool-page-zoom').count(), 0); assert.equal(await page.evaluate(() => window.__pngdeer.urls.size), 0); passCase('replace while processing clears resources')
  await choose(fixtures.png); await compress(); await download('before-unmount'); await page.locator('.tool-page-breadcrumb a').click(); await page.waitForURL(`${origin}/en/image-tools`); assert.equal(await page.evaluate(() => window.__pngdeer.urls.size), 0); assert.equal(await page.evaluate(() => window.__pngdeer.workers.size), 0); passCase('unmount releases object URLs and workers')
  for (const { code } of supportedLocales) {
    await open(code)
    for (const width of [1440,768,390,320]) {
      await layout(code, 'idle', width)
      await checkStory(code, width)
    }
    await choose(fixtures.corrupt); assert.equal(await page.locator('.tool-page-error').innerText(), pngdeerCopy[code].ui.invalid)
    for (const width of [1440,768,390,320]) await layout(code, 'error', width)
    await choose(fixtures.cmyk); assert.equal(await page.locator('.tool-page-error').innerText(), pngdeerCopy[code].ui.unsupportedJpeg)
    for (const width of [1440,768,390,320]) await layout(code, 'unsupported-jpeg', width)
    await reset()
    await page.locator('input[type=file]').setInputFiles({ name: `${'private-pngdeer-长文件名-'.repeat(9)}.png`, mimeType: 'image/png', buffer: Buffer.from(png) })
    await page.waitForFunction(() => !document.querySelector('form button[type=submit]').disabled)
    let release
    const gate = new Promise(resolve => { release = resolve })
    const hold = async route => { await gate; await route.continue() }
    await context.route('**/vendor/pngdeer/**/pngdeer_wasm.js', hold)
    await primary().click()
    await page.waitForFunction(() => Boolean(document.querySelector('.tool-page-status')))
    assert.ok([pngdeerCopy[code].ui.compressing,pngdeerCopy[code].ui.loading].includes(await page.locator('.tool-page-status').innerText()))
    for (const width of [1440,768,390,320]) await layout(code, 'processing', width)
    release()
    await context.unroute('**/vendor/pngdeer/**/pngdeer_wasm.js', hold)
    await page.waitForFunction(() => Boolean(document.querySelector('.transform-panel:nth-of-type(2) .tool-page-zoom')) || Boolean(document.querySelector('.tool-page-error')), undefined, { timeout: 180000 })
    assert.equal(await page.locator('.tool-page-error').count(), 0)
    for (const width of [1440,768,390,320]) { await layout(code, 'success', width); if (width === 320 || width === 768) await screenshot(`03-${code}-success-${width}.png`) }
    await preview()
    await output().locator('.tool-page-zoom').click(); await page.getByRole('dialog').waitFor()
    const modal = await page.getByRole('dialog').boundingBox(); assert.ok(modal.width <= 321)
    const previewDownload = page.locator('.image-previewer-actions button')
    const modalAction = await previewDownload.boundingBox(); assert.ok(modalAction.x >= 0 && modalAction.x + modalAction.width <= 321)
    const close = await page.locator('.image-previewer-toolbar > button').boundingBox()
    assert.ok(modalAction.x + modalAction.width <= close.x)
    assert.ok(await previewDownload.getAttribute('aria-label'))
    const [previewFile] = await Promise.all([page.waitForEvent('download'), previewDownload.click()])
    const previewPath = join(evidence, `preview-${code}.png`); await previewFile.saveAs(previewPath)
    assert.deepEqual(readFileSync(previewPath), pngResult.bytes)
    await screenshot(`04-${code}-preview-320.png`); await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' })
    passCase(`${code}: idle, error, processing, success, long filename and preview across 4 viewports`)
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const { code, name } of supportedLocales) {
    await page.locator('header button[aria-haspopup="menu"]').last().click()
    await page.getByRole('menuitem', { name, exact: true }).click()
    await page.waitForURL(`${origin}/${code}${toolPath}`)
    assert.equal(await page.locator('h1').innerText(), pngdeerCopy[code].tool.name)
  }
  passCase('all five header language switches preserve the tool route')
  await page.evaluate(() => localStorage.setItem('webify:recent-tools', JSON.stringify(['/image-tools/compress-image-with-pngdeer'])))
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' })
  await page.locator(`.dockbar-shortcut[href="/en${toolPath}"]`).waitFor()
  const homeLink = page.locator(`.tools-home a[href="/en${toolPath}"]`)
  assert.ok(await homeLink.count())
  await page.locator('.home-filters button').filter({ hasText: /^Image$/ }).click()
  assert.ok(await homeLink.count())
  await homeLink.first().click(); await page.waitForURL(`${origin}/en${toolPath}`)
  await page.keyboard.press('Meta+k')
  for (const query of ['pngdeer', 'slimdeer']) {
    await page.locator('.dockbar-search input').fill(query)
    const match = page.locator('.dockbar-launcher a')
    await match.getByText(pngdeerCopy.en.tool.name, { exact: true }).waitFor()
    assert.deepEqual(await match.evaluateAll(links => links.map(link => link.getAttribute('href'))), [`/en${toolPath}`])
  }
  await page.keyboard.press('Escape')
  await page.locator('.tool-page-breadcrumb a').click(); await page.waitForURL(`${origin}/en/image-tools`)
  await page.locator(`a[href="/en${toolPath}"]`).first().click(); await page.waitForURL(`${origin}/en${toolPath}`)
  passCase('homepage All/Image filter, category page and command search link to canonical route')
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.privateRequests, [])
  report.environmentLimitations = report.httpErrors.filter(item => item.url === `${origin}/api/tool-stats` && item.status === 503)
  assert.deepEqual(report.httpErrors.filter(item => !report.environmentLimitations.includes(item)), [])
  assert.deepEqual(report.failedRequests, [])
  assert.ok(report.consoleErrors.every(message => message.includes('503 (Service Unavailable)')) && report.consoleErrors.length <= report.environmentLimitations.length)
  assert.ok(report.externalRequests.every(item => item.url.startsWith('https://www.googletagmanager.com/gtag/js?') && item.method === 'GET' && item.body === null))
  passCase('no file content or names in network traffic')
  report.status = 'passed'
}
catch (cause) { report.status = 'failed'; report.failure = String(cause.stack ?? cause); await screenshot('failure.png').catch(() => {}); throw cause }
finally { writeFileSync(join(evidence, 'chrome-results.json'), JSON.stringify(report, null, 2)); await browser.close() }
console.log(`pngdeer Chrome checks passed: ${report.cases.length} cases, ${report.responsive.length} responsive states.`)
