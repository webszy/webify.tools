import assert from 'node:assert/strict'
import { randomFillSync } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'
import { chromium } from 'playwright-core'
import { decode, encode } from 'fast-png'
import { supportedLocales } from '../app/config/locales.ts'
import { targetSizeTools } from '../app/i18n/target-size.ts'
import { en } from '../app/i18n/en.ts'
import { messages as zhCn } from '../app/i18n/zh-cn.ts'
import { messages as zhTw } from '../app/i18n/zh-tw.ts'
import { messages as ja } from '../app/i18n/ja.ts'
import { messages as es } from '../app/i18n/es.ts'

const origin = process.argv[2] ?? 'http://localhost:3001'
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-target-size-evidence')
const directory = mkdtempSync(join(tmpdir(), 'webify-target-size-'))
mkdirSync(evidence, { recursive: true })
const catalogs = { en, 'zh-cn': zhCn, 'zh-tw': zhTw, ja, es }
const report = {
  origin, browser: 'Google Chrome', cases: [], responsive: [], locales: [], downloads: [],
  screenshots: [], errors: [], consoleErrors: [], privateRequests: [], mutations: [], externalRequests: [],
}
const save = (name, bytes) => {
  const path = join(directory, name)
  writeFileSync(path, bytes)
  return path
}
function chunk(type, data) {
  const body = Buffer.isBuffer(data) ? data : Buffer.from(data)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), body])) >>> 0)
  const length = Buffer.alloc(4)
  length.writeUInt32BE(body.length)
  return Buffer.concat([length, Buffer.from(type), body, crc])
}
function uncompressedPng(width, height, color, alpha = false) {
  const channels = alpha ? 4 : 3
  const raw = Buffer.alloc((width * channels + 1) * height)
  for (let y = 0; y < height; y++) {
    const row = y * (width * channels + 1)
    for (let x = 0; x < width; x++) {
      const index = row + 1 + x * channels
      raw[index] = color[0]
      raw[index + 1] = color[1]
      raw[index + 2] = color[2]
      if (alpha) raw[index + 3] = x < 8 ? 0 : 255
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = alpha ? 6 : 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 0 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
function noisyPng(width, height) {
  const data = randomFillSync(new Uint8Array(width * height * 3))
  return Buffer.from(encode({ width, height, channels: 3, data }))
}
function animatedPng() {
  const still = uncompressedPng(32, 32, [20, 40, 60])
  const actl = Buffer.alloc(8)
  actl.writeUInt32BE(2, 0)
  const insert = chunk('acTL', actl)
  return Buffer.concat([still.subarray(0, 33), insert, still.subarray(33)])
}
function animatedWebp() {
  const bytes = Buffer.alloc(30)
  bytes.write('RIFF', 0)
  bytes.writeUInt32LE(22, 4)
  bytes.write('WEBP', 8)
  bytes.write('VP8X', 12)
  bytes.writeUInt32LE(10, 16)
  bytes[20] = 0x02
  return bytes
}
function hugePng() {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(40_000, 0)
  ihdr.writeUInt32BE(40_000, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', Buffer.from([0])),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
function jpegSize(bytes) {
  let offset = 2
  while (offset + 8 < bytes.length) {
    if (bytes[offset] !== 0xff) break
    const marker = bytes[offset + 1]
    if (marker === 0xd8 || marker === 0xd9) { offset += 2; continue }
    const length = bytes.readUInt16BE(offset + 2)
    if (marker >= 0xc0 && marker <= 0xc3) return { height: bytes.readUInt16BE(offset + 5), width: bytes.readUInt16BE(offset + 7) }
    offset += 2 + length
  }
  throw new Error('JPEG size marker was not found')
}

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: !process.argv.includes('--headed'),
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true })
await context.route('**/*', async (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) {
    report.externalRequests.push({ url: request.url(), method: request.method() })
    await route.fulfill({ status: 200, contentType: 'text/plain', body: '' })
    return
  }
  await route.continue()
})
context.on('request', (request) => {
  const body = request.postData() ?? ''
  const item = { url: request.url(), method: request.method(), body: body.slice(0, 200) }
  if (/private-target-size/.test(item.url + body)) report.privateRequests.push(item)
  if (!['GET', 'HEAD'].includes(item.method) && !item.url.includes('/api/stats/')) report.mutations.push(item)
})
await context.addInitScript(() => {
  const NativeWorker = window.Worker
  window.Worker = class extends NativeWorker {
    constructor(...args) {
      super(...args)
      window.__targetSizeWorkers = (window.__targetSizeWorkers ?? 0) + 1
    }
    postMessage(...args) {
      const gate = window.__targetSizeGate
      if (gate?.hold && args[0]?.type === 'process') gate.pending.push(() => super.postMessage(...args))
      else super.postMessage(...args)
    }
  }
  window.__targetSizeGate = {
    hold: false,
    pending: [],
    release() { this.hold = false; const queued = this.pending.splice(0); for (const send of queued) send() },
    discard() { this.hold = false; this.pending.splice(0) },
  }
})
const page = await context.newPage()
page.setDefaultTimeout(90_000)
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') report.consoleErrors.push(message.text())
})

const pass = (name) => { report.cases.push(name); console.log(`PASS ${name}`) }
const summary = () => page.locator('[data-target-status]')
async function open(code = 'en') {
  const response = await page.goto(`${origin}/${code}/image-tools/compress-image-to-target-size`, { waitUntil: 'domcontentloaded' })
  assert.equal(response?.status(), 200)
  await page.locator('h1').waitFor()
  assert.equal(await page.locator('h1').innerText(), targetSizeTools[code].name)
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  assert.equal(await page.locator('meta[name="description"]').getAttribute('content'), targetSizeTools[code].seoDescription)
  assert.equal(await page.title(), targetSizeTools[code].seoTitle)
}
async function replaceIfNeeded() {
  const replace = page.locator('.compression-file-row .compression-file-action').first()
  if (await replace.count()) {
    await replace.click()
    await page.locator('.compression-picker input[type=file]').waitFor({ state: 'attached' })
  }
}
async function supply(path) {
  const input = page.locator('.compression-picker input[type=file]')
  await input.waitFor({ state: 'attached', timeout: 15000 })
  // The SSR input exists before Vue binds @change. Setting files earlier is lost on hydrate.
  await page.waitForFunction(() => {
    const root = document.querySelector('.compression-picker .file-picker')
    return Boolean(root && root.__vueParentComponent)
  })
  let lastError = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await input.setInputFiles(path)
    const accepted = await page.locator('.compression-file-row h3, .compression-error').first().waitFor({ timeout: 8000 }).then(() => true).catch(() => false)
    if (accepted) return
    lastError = new Error(`file input did not accept ${path} on attempt ${attempt + 1}`)
  }
  throw lastError
}
async function choose(path) {
  await replaceIfNeeded()
  await supply(path)
  await page.locator('[data-compress]:not([disabled])').waitFor()
}
async function setTarget(amount, unit = 'kb') {
  await page.locator('[data-target-amount]').fill(String(amount))
  await page.locator('[data-target-unit]').selectOption(unit)
}
async function compress() {
  await page.locator('[data-compress]').click()
  await summary().waitFor()
}
async function raster(name, width, height, type, quality) {
  const bytes = await page.evaluate(async ({ width, height, type, quality }) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    const image = context.createImageData(width, height)
    let seed = 0xabcdef
    for (let index = 0; index < image.data.length; index += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      image.data[index] = seed & 255
      image.data[index + 1] = (seed >>> 8) & 255
      image.data[index + 2] = (seed >>> 16) & 255
      image.data[index + 3] = 255
    }
    context.putImageData(image, 0, 0)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, quality))
    if (!blob) return null
    return [...new Uint8Array(await blob.arrayBuffer())]
  }, { width, height, type, quality })
  assert.ok(bytes, `browser could not encode ${type}`)
  return { path: save(name, Buffer.from(bytes)), size: bytes.length, bytes: Buffer.from(bytes) }
}
async function sampleColor(bytes, x, y) {
  return page.evaluate(async ({ bytes, x, y }) => {
    const blob = new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })
    const bitmap = await createImageBitmap(blob)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    const pixel = context.getImageData(x, y, 1, 1).data
    return [pixel[0], pixel[1], pixel[2]]
  }, { bytes: [...bytes], x, y })
}

try {
  await page.goto('about:blank')
  const small = await raster('private-target-size-small.jpg', 48, 48, 'image/jpeg', 0.8)
  let photo = null
  for (const width of [320, 480, 640, 800]) {
    const height = Math.round(width * 0.75)
    const high = await raster(`private-target-size-photo-${width}.jpg`, width, height, 'image/jpeg', 0.92)
    const low = await raster(`private-target-size-photo-${width}-q40.jpg`, width, height, 'image/jpeg', 0.4)
    const scaled = await raster(`private-target-size-photo-${width}-scaled.jpg`, Math.round(width * 0.4), Math.round(height * 0.4), 'image/jpeg', 0.4)
    if (high.size > 100_000 && low.size < 100_000 && low.size > 20_000 && scaled.size <= 20_000) {
      photo = { ...high, width, height }
      break
    }
  }
  assert.ok(photo, 'could not build a JPEG that fits 100 KB only after a quality search')
  let wide = null
  for (const width of [720, 960, 1200]) {
    const high = await raster(`private-target-size-wide-${width}.webp`, width, Math.round(width * 0.7), 'image/webp', 0.95)
    const low = await raster(`private-target-size-wide-${width}-q40.webp`, width, Math.round(width * 0.7), 'image/webp', 0.4)
    if (high.size > 200_000 && low.size < 200_000) { wide = high; break }
  }
  assert.ok(wide, 'could not build a WebP larger than 200 KB whose low quality fits')
  const flat = save('private-target-size-flat.png', uncompressedPng(180, 180, [240, 80, 40]))
  assert.ok(readFileSync(flat).length > 50_000)
  const noisy = save('private-target-size-noisy.png', noisyPng(420, 280))
  assert.ok(readFileSync(noisy).length > 20_000)
  const clear = save('private-target-size-clear.png', uncompressedPng(96, 64, [10, 120, 200], true))
  const longName = save('private-target-size-very-long-original-name-for-a-narrow-layout.jpg', small.bytes)
  const fixtures = {
    corrupt: save('private-target-size-corrupt.png', Buffer.from(readFileSync(flat)).subarray(0, 24)),
    huge: save('private-target-size-huge.png', hugePng()),
    animatedPng: save('private-target-size-animated.png', animatedPng()),
    animatedWebp: save('private-target-size-animated.webp', animatedWebp()),
    fake: save('private-target-size-fake.png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')),
    empty: save('private-target-size-empty.jpg', Buffer.alloc(0)),
  }

  console.log('FIXTURES', { small: small.size, photo: photo.size, photoWidth: photo.width, wide: wide.size, flat: readFileSync(flat).length, noisy: readFileSync(noisy).length })

  await open('en')
  assert.match(await page.locator('body').innerText(), /How to Compress an Image to a Specific Size/)
  assert.match(await page.locator('body').innerText(), /not uploaded/i)
  await choose(small.path)
  await setTarget(500, 'kb')
  await page.locator('[data-output-format]').selectOption('keep')
  await compress()
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  assert.equal(await summary().getAttribute('data-output-bytes'), String(small.size))
  assert.equal(await summary().getAttribute('data-output-mime'), 'image/jpeg')
  assert.equal(await summary().getAttribute('data-output-width'), '48')
  assert.match(await page.locator('body').innerText(), /Target size achieved/)
  assert.match(await page.locator('body').innerText(), /original file was not re-encoded/i)
  assert.match(await page.locator('body').innerText(), /EXIF was not removed/)
  pass('original already within the target')

  await page.getByRole('button', { name: '100 KB', exact: true }).click()
  assert.equal(await summary().getAttribute('data-target-status'), 'stale')
  assert.equal(await page.locator('[data-download]').isDisabled(), true)
  pass('changing the target marks the previous result stale')
  await page.getByRole('button', { name: '500 KB', exact: true }).click()
  assert.equal(await summary().getAttribute('data-target-status'), 'stale')
  assert.equal(await page.locator('[data-download]').isDisabled(), true)
  await compress()
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  assert.equal(await page.locator('[data-download]').isDisabled(), false)

  await page.locator('.compression-preview').first().click()
  await page.locator('[role="dialog"]').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('[role="dialog"]').waitFor({ state: 'hidden' })
  pass('original preview opens')

  await choose(photo.path)
  await setTarget(100, 'kb')
  await page.locator('[data-output-format]').selectOption('keep')
  await page.locator('[data-allow-resize]').setChecked(false)
  await compress()
  const jpegBytes = Number(await summary().getAttribute('data-output-bytes'))
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  assert.ok(jpegBytes <= 100_000 && jpegBytes > 0)
  assert.equal(await summary().getAttribute('data-output-mime'), 'image/jpeg')
  assert.equal(await summary().getAttribute('data-output-width'), String(photo.width))
  assert.equal(await summary().getAttribute('data-output-height'), String(photo.height))
  const [jpegDownload] = await Promise.all([page.waitForEvent('download'), page.locator('[data-download]').click()])
  assert.equal(jpegDownload.suggestedFilename(), `private-target-size-photo-${photo.width}-compressed-100kb.jpg`)
  const jpegFile = readFileSync(await jpegDownload.path())
  assert.equal(jpegFile.length, jpegBytes)
  assert.deepEqual(jpegSize(jpegFile), { width: photo.width, height: photo.height })
  report.downloads.push({ name: jpegDownload.suggestedFilename(), bytes: jpegFile.length })
  pass('jpeg compresses to 100 KB at the original resolution')

  await choose(wide.path)
  await setTarget(200, 'kb')
  await page.locator('[data-output-format]').selectOption('keep')
  await compress()
  const webpBytes = Number(await summary().getAttribute('data-output-bytes'))
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  assert.ok(webpBytes <= 200_000)
  assert.equal(await summary().getAttribute('data-output-mime'), 'image/webp')
  pass('webp compresses to 200 KB')

  await choose(flat)
  await setTarget(50, 'kb')
  await page.locator('[data-output-format]').selectOption('keep')
  await page.locator('[data-allow-resize]').setChecked(false)
  await compress()
  const flatBytes = Number(await summary().getAttribute('data-output-bytes'))
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  assert.ok(flatBytes <= 50_000)
  assert.ok(flatBytes < readFileSync(flat).length)
  assert.equal(await summary().getAttribute('data-output-mime'), 'image/png')
  assert.equal(await summary().getAttribute('data-output-width'), '180')
  assert.match(await page.locator('body').innerText(), /Lossless PNG/)
  const [pngDownload] = await Promise.all([page.waitForEvent('download'), page.locator('[data-download]').click()])
  const pngFile = readFileSync(await pngDownload.path())
  const decoded = decode(pngFile)
  assert.equal(pngFile.length, flatBytes)
  assert.equal(decoded.width, 180)
  assert.equal(decoded.height, 180)
  assert.match(pngDownload.suggestedFilename(), /-compressed-50kb\.png$/)
  pass('png lossless optimization reaches 50 KB')

  await choose(noisy)
  await setTarget(20, 'kb')
  await page.locator('[data-output-format]').selectOption('keep')
  await page.locator('[data-allow-resize]').setChecked(false)
  await compress()
  assert.equal(await summary().getAttribute('data-target-status'), 'missed')
  const missedPng = Number(await summary().getAttribute('data-output-bytes'))
  assert.ok(missedPng > 20_000)
  assert.equal(await summary().getAttribute('data-output-mime'), 'image/png')
  assert.equal(await summary().getAttribute('data-output-width'), '420')
  assert.equal(await summary().getAttribute('data-output-height'), '280')
  assert.match(await page.locator('body').innerText(), /Target size could not be achieved/)
  assert.match(await page.locator('body').innerText(), /still larger than the target/i)
  assert.match(await page.locator('body').innerText(), /Lossless PNG optimization could not reach/)
  assert.equal(await page.locator('[data-download]').isDisabled(), false)
  pass('png lossless optimization can miss the target and stay downloadable')

  await choose(photo.path)
  await setTarget(20, 'kb')
  await page.locator('[data-output-format]').selectOption('keep')
  await page.locator('[data-allow-resize]').setChecked(false)
  await compress()
  assert.equal(await summary().getAttribute('data-target-status'), 'missed')
  assert.equal(await summary().getAttribute('data-output-width'), String(photo.width))
  assert.equal(await summary().getAttribute('data-output-height'), String(photo.height))
  assert.ok(Number(await summary().getAttribute('data-output-bytes')) > 20_000)
  assert.match(await page.locator('body').innerText(), /lowest allowed quality/i)
  pass('original dimensions cannot reach 20 KB')

  await page.locator('[data-allow-resize]').setChecked(true)
  assert.equal(await summary().getAttribute('data-target-status'), 'stale')
  await compress()
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  const resizedWidth = Number(await summary().getAttribute('data-output-width'))
  const resizedHeight = Number(await summary().getAttribute('data-output-height'))
  assert.ok(resizedWidth < photo.width && resizedHeight < photo.height)
  assert.ok(resizedWidth >= 64 && resizedHeight >= 64)
  assert.ok(Math.abs(resizedWidth / resizedHeight - photo.width / photo.height) < 0.05)
  assert.ok(Number(await summary().getAttribute('data-output-bytes')) <= 20_000)
  pass('reducing dimensions reaches 20 KB without changing the aspect ratio')

  await choose(clear)
  await setTarget(100, 'kb')
  await page.locator('[data-output-format]').selectOption('image/jpeg')
  await page.locator('[data-transparency-warning]').waitFor()
  await page.locator('[data-background]').fill('#ff0000')
  await page.locator('[data-allow-resize]').setChecked(false)
  await compress()
  assert.equal(await summary().getAttribute('data-output-mime'), 'image/jpeg')
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  const [clearDownload] = await Promise.all([page.waitForEvent('download'), page.locator('[data-download]').click()])
  const clearFile = readFileSync(await clearDownload.path())
  const pixel = await sampleColor(clearFile, 2, 32)
  assert.ok(pixel[0] > 200 && pixel[1] < 50 && pixel[2] < 50, `transparent pixel became ${pixel}`)
  assert.match(clearDownload.suggestedFilename(), /\.jpg$/)
  pass('transparent png converted to jpeg uses the chosen background')

  const tiny = encode({ width: 16, height: 16, channels: 3, data: new Uint8Array(16 * 16 * 3) })
  await choose(save('private-target-size-tiny.png', tiny))
  await compress()
  const increase = (Number(await summary().getAttribute('data-output-bytes')) / tiny.length - 1) * 100
  assert.ok(increase > 100)
  assert.ok((await summary().innerText()).includes(`${new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(increase)}% larger`))
  pass('size increase above 100% matches the actual encoded bytes')

  const invalid = [
    ['0', 'kb', en.errors.targetInvalid],
    ['-5', 'kb', en.errors.targetInvalid],
    ['1e2', 'kb', en.errors.targetInvalid],
    ['', 'kb', en.errors.targetInvalid],
    ['0.5', 'kb', en.errors.targetTooSmall],
    ['21', 'mb', en.errors.targetTooLarge],
  ]
  for (const [amount, unit, message] of invalid) {
    await page.locator('[data-target-amount]').fill(amount)
    await page.locator('[data-target-unit]').selectOption(unit)
    await page.locator('[role="alert"]').waitFor()
    assert.match(await page.locator('[role="alert"]').innerText(), new RegExp(message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.equal(await page.locator('[data-compress]').isDisabled(), true)
  }
  await setTarget(20, 'mb')
  assert.equal(await page.locator('[role="alert"]').count(), 0)
  assert.equal(await page.locator('[data-compress]').isDisabled(), false)
  pass('invalid and out-of-range targets are rejected')

  await replaceIfNeeded()
  for (const [name, path, message] of [
    ['corrupt', fixtures.corrupt, en.errors.unableReadImage],
    ['huge', fixtures.huge, `${en.errors.unableReadImage}|${en.errors.imageTooLarge}`],
    ['animated png', fixtures.animatedPng, en.errors.animatedPng],
    ['animated webp', fixtures.animatedWebp, en.errors.animatedWebp],
    ['forged', fixtures.fake, en.errors.unsupportedJpegWebpPng],
    ['empty', fixtures.empty, en.errors.imageEmpty],
  ]) {
    await supply(path)
    await page.locator('[role="alert"]').waitFor()
    const pattern = new RegExp(message.split('|').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))
    assert.match(await page.locator('[role="alert"]').innerText(), pattern, name)
    pass(`rejected ${name}`)
  }

  await choose(photo.path)
  await replaceIfNeeded()
  await supply(photo.path)
  await page.locator('[data-compress]:not([disabled])').waitFor()
  assert.match(await page.locator('.compression-file-row h3').first().innerText(), /private-target-size-photo/)
  pass('the same file can be selected again')

  await replaceIfNeeded()
  await page.locator('.file-picker').evaluate((picker, bytes) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(bytes)], 'private-target-size-untyped.jpg'))
    picker.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }))
  }, [...small.bytes])
  await page.locator('[data-compress]:not([disabled])').waitFor()
  await compress()
  assert.equal(await summary().getAttribute('data-output-bytes'), String(small.size))
  pass('dropped JPEG with no declared MIME type is validated from its bytes')

  await choose(photo.path)
  await page.evaluate(() => { window.__targetSizeGate.hold = true })
  await setTarget(100, 'kb')
  await page.locator('[data-output-format]').selectOption('keep')
  await page.locator('[data-allow-resize]').setChecked(false)
  await page.locator('[data-compress]').click()
  await page.locator('[data-cancel]').waitFor()
  await page.getByRole('status').filter({ hasText: /Preparing image|Searching compression/ }).waitFor()
  await page.locator('[data-cancel]').click()
  await page.locator('[data-cancel]').waitFor({ state: 'detached' })
  assert.equal(await summary().count(), 0)
  assert.match(await page.locator('body').innerText(), /Compression cancelled/)
  await page.evaluate(() => window.__targetSizeGate.discard())
  await page.waitForTimeout(400)
  assert.equal(await summary().count(), 0)
  pass('cancelling keeps the original and drops the old job')

  await page.evaluate(() => { window.__targetSizeGate.hold = true })
  await page.locator('[data-compress]').click()
  await page.locator('[data-cancel]').waitFor()
  await page.getByRole('button', { name: 'Replace image' }).click()
  await supply(small.path)
  await page.locator('.compression-file-row h3').first().waitFor()
  assert.match(await page.locator('.compression-file-row h3').first().innerText(), /private-target-size-small/)
  await page.evaluate(() => window.__targetSizeGate.discard())
  await page.waitForTimeout(500)
  assert.equal(await summary().count(), 0)
  assert.equal(await page.locator('[data-target-amount]').inputValue(), '100')
  pass('switching files cancels the old compression and keeps the target')

  await setTarget(500, 'kb')
  await compress()
  const [sameDownload] = await Promise.all([page.waitForEvent('download'), page.locator('[data-download]').click()])
  assert.equal(sameDownload.suggestedFilename(), 'private-target-size-small-compressed-500kb.jpg')
  pass('download name uses the target token and the encoded extension')

  let limitedWorkers = 0
  const workerModule = /\/target-size\.worker\.ts\?/
  await context.route(workerModule, async (route) => {
    const response = await route.fetch()
    limitedWorkers++
    await route.fulfill({ response, body: `self.OffscreenCanvas = undefined;\n${await response.text()}` })
  })
  await open()
  await choose(photo.path)
  await compress()
  assert.ok(limitedWorkers > 0)
  assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
  assert.ok(Number(await summary().getAttribute('data-output-bytes')) <= 100_000)
  await context.unroute(workerModule)
  pass('main-thread encoder produces a fitting JPEG when worker canvas is unavailable')

  await choose(longName)
  for (const width of [1440, 1280, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 800 ? 900 : 1100 })
    await page.waitForTimeout(150)
    const box = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
      compress: document.querySelector('[data-compress]')?.getBoundingClientRect().width ?? 0,
    }))
    assert.ok(box.scroll <= box.client + 1, `overflow at ${width}: ${box.scroll} > ${box.client}`)
    assert.ok(box.compress >= 44, `compress control is too small at ${width}`)
    const shot = join(evidence, `target-size-${width}.png`)
    await page.screenshot({ path: shot, fullPage: true })
    report.screenshots.push(shot)
    report.responsive.push({ width, ...box })
    pass(`layout at ${width}px`)
  }

  await page.setViewportSize({ width: 1440, height: 1100 })
  for (const { code, name } of supportedLocales) {
    const copy = catalogs[code]
    const tool = targetSizeTools[code]
    if (code !== 'en') {
      await page.locator('header button[aria-label][aria-haspopup="menu"]').click()
      await page.getByRole('menuitem', { name, exact: true }).click()
      await page.waitForURL(`**/${code}/image-tools/compress-image-to-target-size`)
      await summary().waitFor()
      assert.equal(await page.locator('h1').innerText(), tool.name)
      assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
    }
    assert.doesNotMatch(await page.locator('body').innerText(), /tools\.compress-image-to-target-size/)
    await choose(longName)
    await setTarget(code === 'es' ? '1,5' : '1.5', 'mb')
    await page.locator('[data-output-format]').selectOption('keep')
    await page.evaluate(() => { window.__targetSizeGate.hold = true })
    await page.locator('[data-output-format]').selectOption('image/webp')
    await page.locator('[data-compress]').click()
    await page.getByRole('status').filter({ hasText: tool.ui.stagePreparing }).waitFor()
    await page.evaluate(() => window.__targetSizeGate.release())
    await summary().waitFor()
    await page.locator('[data-output-format]').selectOption('keep')
    await compress()
    assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
    assert.match(await page.locator('body').innerText(), new RegExp(tool.ui.achieved.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    await page.locator('[data-target-unit]').selectOption('kb')
    await page.locator('[data-target-amount]').fill('0')
    assert.match(await page.locator('[role="alert"]').innerText(), new RegExp(copy.errors.targetInvalid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    await page.locator('[data-target-amount]').fill('0.2')
    assert.match(await page.locator('[role="alert"]').innerText(), new RegExp(copy.errors.targetTooSmall.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    await setTarget(code === 'es' ? '1,5' : '1.5', 'mb')
    assert.equal(await summary().getAttribute('data-target-status'), 'stale')
    assert.ok(await page.locator('[data-download]').isDisabled())
    await compress()
    assert.equal(await summary().getAttribute('data-target-status'), 'achieved')
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
      const story = page.getByRole('region', { name: copy.toolStory.defaultTitle, exact: true })
      assert.deepEqual(await story.locator('p').allTextContents(), tool.story.paragraphs)
      assert.equal(await story.locator('footer').count(), 0)
      if ((code === 'en' && width === 1440) || (code === 'zh-cn' && width === 390)) {
        const shot = join(evidence, `story-${code}-${width}.png`)
        await story.screenshot({ path: shot })
        report.screenshots.push(shot)
      }
      const workspace = await page.locator('.compression-tool').boundingBox()
      assert.ok(workspace.width <= 960 && Math.abs(workspace.x * 2 + workspace.width - width) <= 2)
      await page.locator('.compression-preview').last().click()
      const dialog = page.getByRole('dialog')
      await dialog.waitFor()
      const box = await dialog.boundingBox()
      assert.ok(box.width <= width + 1)
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      report.responsive.push({ locale: code, width, workspaceWidth: workspace.width })
    }
    await page.setViewportSize({ width: 1440, height: 1100 })
    report.locales.push(code)
    pass(`locale ${code}`)
  }

  for (const { code } of supportedLocales) {
    await open(code)
    const picker = page.locator('.compression-picker')
    await picker.waitFor()
    assert.ok((await picker.innerText()).includes(targetSizeTools[code].ui.drop))
  }

  assert.deepEqual(report.externalRequests, [], 'Direct visits and tool actions must stay local')
  for (const path of [
    '/en/image-tools/compress-image',
    '/en/image-tools/resize-image',
    '/en/image-tools/convert-image',
    '/en/image-tools/png-optimizer',
    '/en/image-tools/compress-images-with-slimdeer',
  ]) {
    const response = await page.goto(`${origin}${path}`, { waitUntil: 'domcontentloaded' })
    assert.equal(response?.status(), 200, path)
    assert.ok((await page.locator('h1').innerText()).trim())
    assert.ok(await page.locator('input[type=file]').count())
    const hrefs = await page.locator('a').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')))
    assert.ok(hrefs.some(href => href?.includes('/image-tools/compress-image-to-target-size')), path)
    pass(`existing tool still opens ${path}`)
  }

  assert.deepEqual(report.privateRequests, [])
  assert.deepEqual(report.mutations, [])
  assert.deepEqual(report.errors, [])
  const consoleNoise = report.consoleErrors.filter(text => !/favicon|Download the Vue Devtools/i.test(text))
  assert.deepEqual(consoleNoise, [])
  writeFileSync(join(evidence, 'report.json'), JSON.stringify(report, null, 2))
  console.log(`EVIDENCE ${evidence}`)
}
catch (error) {
  const text = await page.locator('body').innerText().catch(() => '')
  const alerts = await page.locator('[role="alert"]').allInnerTexts().catch(() => [])
  console.error('ALERTS', alerts)
  console.error('BODY', text.slice(0, 2000))
  console.error('PAGE_ERRORS', report.errors)
  console.error('CONSOLE', report.consoleErrors)
  throw error
}
finally {
  await browser.close()
}
