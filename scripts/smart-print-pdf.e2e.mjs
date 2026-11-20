import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { decodePDFRawStream, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { decode } from 'fast-png'
import { calculatePrintLayout } from '../app/utils/print-layout/index.ts'
import { printToolsCopy } from '../app/i18n/print-tools.ts'
import { smartPrintCopy } from '../app/i18n/smart-print.ts'
import { supportedLocales } from '../app/config/locales.ts'

const origin = process.argv[2] ?? 'http://localhost:3001'
const slug = process.argv[4] ?? 'print-multiple-images-on-one-page'
const heading = locale => printToolsCopy[locale][slug]?.name ?? smartPrintCopy[locale].ui.heading
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-smart-print-pdf')
const directory = mkdtempSync(join(tmpdir(), 'webify-print-pdf-fixtures-'))
mkdirSync(evidence, { recursive: true })
const report = { browser: 'Google Chrome', slug, cases: [], comparisons: [], qualityChecks: [], responsive: [], errors: [], consoleErrors: [], privateRequests: [], mutations: [], externalRequests: [], downloads: 0 }
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1800 }, acceptDownloads: true, reducedMotion: 'reduce' })
await context.route('**/*', async route => {
  const request = route.request(), url = new URL(request.url())
  if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) {
    report.externalRequests.push({ url: request.url(), method: request.method() })
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  }
  else await route.continue()
})
context.on('request', request => {
  if ((request.url() + (request.postData() ?? '')).includes('private-print-pdf')) report.privateRequests.push(request.url())
  if (!['GET', 'HEAD'].includes(request.method())) report.mutations.push(request.method() + ' ' + request.url())
})
await context.addInitScript(() => {
  const state = { urls: new Set(), canvases: [], reads: 0, decodes: 0, conversions: 0, created: 0, paused: false, pending: [], printed: 0 }
  const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = blob => { const url = create(blob); state.urls.add(url); state.created++; return url }
  URL.revokeObjectURL = url => { state.urls.delete(url); revoke(url) }
  const read = Blob.prototype.arrayBuffer
  Blob.prototype.arrayBuffer = async function () {
    if (this instanceof File) {
      state.reads++
      if (state.paused) await new Promise(resolve => state.pending.push(resolve))
    }
    return read.call(this)
  }
  const createElement = document.createElement.bind(document)
  document.createElement = function (name, ...args) { const element = createElement(name, ...args); if (name.toLowerCase() === 'canvas') state.canvases.push(element); return element }
  const toBlob = HTMLCanvasElement.prototype.toBlob
  HTMLCanvasElement.prototype.toBlob = function (...args) { state.conversions++; return toBlob.apply(this, args) }
  const NativeImage = Image
  window.Image = class extends NativeImage { constructor(...args) { super(...args); state.decodes++ } }
  state.resume = () => { state.paused = false; state.pending.splice(0).forEach(resolve => resolve()) }
  window.print = () => { state.printed++ }
  window.__printPdf = state
})
const page = await context.newPage()
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })
page.on('download', () => report.downloads++)
page.on('dialog', async dialog => { report.errors.push('Unexpected dialog: ' + dialog.message()); await dialog.dismiss() })
const save = (name, bytes) => { const path = join(directory, name); writeFileSync(path, bytes); return path }
function pngChunk(type, data) {
  const payload = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4), crc = Buffer.alloc(4)
  length.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(payload))
  return Buffer.concat([length, payload, crc])
}
const nextDownload = () => {
  const event = page.waitForEvent('download', { timeout: 90000 })
  void event.catch(() => {})
  return event
}
async function clickDownload() {
  await page.locator('[data-download-pdf]').evaluate(element => element.scrollIntoView({ block: 'center' }))
  await page.locator('[data-download-pdf]').click()
}
async function open(locale = 'en') {
  const response = await page.goto(`${origin}/${locale}/${slug}`)
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
  await page.locator('[data-download-pdf]').waitFor()
  assert.equal(await page.locator('[data-download-pdf]').isDisabled(), true)
}
async function add(files) {
  const count = await page.locator('.smart-print-image').count()
  await page.locator('input[type=file]').setInputFiles(files)
  await page.waitForFunction(expected => document.querySelectorAll('.smart-print-image').length === expected, count + files.length)
  await page.waitForFunction(() => !document.querySelector('.smart-print-reading'))
  assert.equal(await page.locator('.smart-print-errors li').count(), 0)
}
async function clear(locale = 'en') {
  await page.getByRole('button', { name: smartPrintCopy[locale].ui.clear, exact: true }).click()
  assert.equal(await page.locator('[data-download-pdf]').isDisabled(), true)
}
async function mode(value, locale = 'en') {
  const copy = smartPrintCopy[locale].ui
  await page.locator('.smart-print-modes label').filter({ hasText: value === 'auto' ? copy.auto : copy.perPage.replace('{count}', value) }).click()
}
async function capture(name, locale = 'en') {
  await page.setViewportSize({ width: 1440, height: 1800 })
  const values = await page.evaluate(() => ({
    images: Array.from(document.querySelectorAll('.smart-print-image')).map(row => {
      const [widthPx, heightPx] = row.querySelector('[data-image-dimensions]').textContent.match(/\d+/g).map(Number)
      return { id: row.dataset.imageId, widthPx, heightPx, rotation: Number(row.dataset.rotation) }
    }),
    mode: document.querySelector('.smart-print-modes input:checked').value,
    orientation: document.querySelector('.smart-print-orientation input:checked').value,
    marginMm: Number(document.querySelector('.smart-print-measurements input').value),
    gapMm: Number(document.querySelectorAll('.smart-print-measurements input')[1].value),
  }))
  const common = { images: values.images, paper: 'A4', orientation: values.orientation, marginMm: values.marginMm, gapMm: values.gapMm }
  const layout = calculatePrintLayout(values.mode === 'auto' ? { ...common, mode: 'auto' } : { ...common, mode: 'grid', grid: Number(values.mode) })
  const quality = await page.locator('[data-image-dpi]').evaluateAll(elements => elements.map(element => ({ id: element.closest('[data-image-id]').dataset.imageId, dpi: Number(element.dataset.imageDpi), level: element.dataset.qualityLevel, text: element.textContent })))
  const expectedQuality = layout.pages.flatMap(sheet => sheet.items).map(item => {
    const image = values.images.find(image => image.id === item.imageId), swapped = item.rotation % 180 !== 0
    const dpi = Math.min((swapped ? image.heightPx : image.widthPx) * 25.4 / item.widthMm, (swapped ? image.widthPx : image.heightPx) * 25.4 / item.heightMm)
    return { id: item.imageId, dpi, level: dpi >= 300 ? 'good' : dpi >= 200 ? 'acceptable' : dpi >= 150 ? 'low' : 'veryLow' }
  })
  assert.equal(quality.length, expectedQuality.length)
  for (const expected of expectedQuality) {
    const actual = quality.find(item => item.id === expected.id)
    assert.ok(Math.abs(actual.dpi - expected.dpi) < 1e-7)
    assert.equal(actual.level, expected.level)
    assert.ok(actual.text.includes(smartPrintCopy[locale].ui.qualityLevels[expected.level]))
  }
  const veryLow = expectedQuality.filter(item => item.level === 'veryLow').length
  assert.equal(await page.locator('[data-quality-warning]').count(), veryLow > 0 ? 1 : 0)
  assert.equal(await page.locator('[data-download-pdf]').isEnabled(), true, 'DPI advice never blocks download')
  report.qualityChecks.push({ name, images: quality.length, veryLow, status: 'passed' })
  const previews = []
  for (let index = 0; index < layout.pages.length; index++) {
    if (layout.pages.length > 1) await page.getByRole('combobox', { name: smartPrintCopy[locale].ui.choosePage, exact: true }).selectOption(String(index))
    await page.evaluate(() => scrollTo(0, 0))
    const path = join(evidence, `${name}-preview-${index + 1}.png`)
    const bytes = await page.locator('[data-print-paper]').screenshot({ path })
    previews.push(decode(bytes))
  }
  return { layout, previews, images: values.images }
}
const colorAt = (image, x, y) => {
  const offset = (Math.max(0, Math.min(image.height - 1, Math.floor(y * image.height))) * image.width + Math.max(0, Math.min(image.width - 1, Math.floor(x * image.width)))) * image.channels
  return Array.from(image.data.subarray(offset, offset + 3))
}
async function checkPdf(path, snapshot, name) {
  const document = await PDFDocument.load(readFileSync(path))
  assert.equal(document.getPageCount(), snapshot.layout.pages.length)
  assert.equal(document.catalog.getOrCreateViewerPreferences().getPrintScaling(), 'None')
  for (const [index, spec] of snapshot.layout.pages.entries()) {
    const pdfPage = document.getPage(index)
    assert.ok(Math.abs(pdfPage.getWidth() - spec.widthMm * 72 / 25.4) < 1e-7)
    assert.ok(Math.abs(pdfPage.getHeight() - spec.heightMm * 72 / 25.4) < 1e-7)
    const contents = pdfPage.node.Contents()
    const operators = Array.from({ length: contents.size() }, (_, i) => {
      const stream = document.context.lookup(contents.get(i))
      assert.ok(stream instanceof PDFRawStream)
      return Buffer.from(decodePDFRawStream(stream).decode()).toString()
    }).join('\n')
    const drawn = [...operators.matchAll(/\/(\S+) Do\b/g)].map(match => match[1])
    assert.equal(drawn.length, spec.items.length, 'Every expected image is drawn exactly once')
    assert.doesNotMatch(operators, /\bBT\b/, 'Quality advice and UI text are never written to the PDF')
    const objects = pdfPage.node.Resources().lookup(PDFName.of('XObject'))
    for (const [itemIndex, item] of spec.items.entries()) {
      const image = document.context.lookup(objects.get(PDFName.of(drawn[itemIndex])))
      const source = snapshot.images.find(source => source.id === item.imageId)
      assert.equal(Number(image.dict.get(PDFName.of('Width')).toString()), source.widthPx)
      assert.equal(Number(image.dict.get(PDFName.of('Height')).toString()), source.heightPx)
    }
    const preview = snapshot.previews[index]
    const prefix = join(evidence, `${name}-pdf-${index + 1}`)
    execFileSync('pdftoppm', ['-f', String(index + 1), '-l', String(index + 1), '-scale-to-x', String(preview.width), '-scale-to-y', '-1', '-singlefile', '-png', path, prefix], { timeout: 30000, stdio: 'pipe' })
    const rendered = decode(readFileSync(prefix + '.png'))
    let mismatched = 0, totalError = 0, samples = 0
    for (let y = 1; y < preview.height - 1; y += 2) for (let x = 1; x < preview.width - 1; x += 2) {
      const a = colorAt(preview, x / preview.width, y / preview.height), b = colorAt(rendered, x / preview.width, y / preview.height)
      const differences = a.map((value, i) => Math.abs(value - b[i]))
      if (Math.max(...differences) > 50) mismatched++
      totalError += differences.reduce((sum, value) => sum + value, 0) / 3
      samples++
    }
    // Probe solid quadrant interiors, away from text antialiasing and color seams.
    for (const item of spec.items) for (const [x, y] of [[.15, .3], [.85, .3], [.15, .8], [.85, .8], [.47, .53]]) {
      const px = (item.xMm + item.widthMm * x) / spec.widthMm, py = (item.yMm + item.heightMm * y) / spec.heightMm
      const a = colorAt(preview, px, py), b = colorAt(rendered, px, py)
      assert.ok(a.every((channel, i) => Math.abs(channel - b[i]) < 30), `${name}/${index + 1} image ${item.imageId} corner/alpha probe: ${a} vs ${b}`)
    }
    const difference = mismatched / samples, meanError = totalError / samples
    assert.ok(difference < .035 && meanError < 5, `${name}/${index + 1} preview/PDF mismatch ${difference}, RGB error ${meanError}`)
    report.comparisons.push({ name, page: index + 1, images: spec.items.length, widthMm: spec.widthMm, heightMm: spec.heightMm, difference, meanError, status: 'passed' })
  }
  assert.equal(await page.evaluate(() => window.__printPdf.canvases.every(canvas => canvas.width === 0 && canvas.height === 0)), true, 'All temporary export Canvas surfaces are released')
}
async function download(name, snapshot, locale = 'en') {
  snapshot ??= await capture(name, locale)
  const before = await page.evaluate(() => ({ reads: window.__printPdf.reads, decodes: window.__printPdf.decodes, conversions: window.__printPdf.conversions, heap: performance.memory?.usedJSHeapSize }))
  const started = performance.now()
  const failed = page.locator('.smart-print-export [role=alert]').waitFor({ timeout: 90000 }).then(async () => { throw new Error(await page.locator('.smart-print-export [role=alert]').innerText()) })
  const event = Promise.race([nextDownload(), failed])
  void event.catch(() => {})
  await clickDownload()
  const file = await event
  assert.equal(file.suggestedFilename(), 'smart-print-a4.pdf')
  const path = join(evidence, name + '.pdf')
  await file.saveAs(path)
  const elapsedMs = performance.now() - started
  assert.equal(await file.failure(), null)
  await page.waitForFunction(() => document.querySelector('.smart-print-export').getAttribute('aria-busy') === 'false')
  await checkPdf(path, snapshot, name)
  const after = await page.evaluate(() => ({ reads: window.__printPdf.reads, decodes: window.__printPdf.decodes, conversions: window.__printPdf.conversions, heap: performance.memory?.usedJSHeapSize }))
  report.cases.push({ name, pages: snapshot.layout.pages.length, images: snapshot.images.length, elapsedMs, before, after, status: 'passed' })
  return path
}
async function responsive(locale, state) {
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 })
    const button = page.locator('[data-download-pdf]')
    await button.evaluate(element => element.scrollIntoView({ block: 'center' }))
    const values = await button.evaluate(element => {
      const rect = element.getBoundingClientRect(), top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
      return { scrollWidth: document.documentElement.scrollWidth, visible: top === element || element.contains(top), width: rect.width, height: rect.height }
    })
    assert.ok(values.scrollWidth <= width + 1, `${locale}/${state}/${width} horizontal overflow`)
    assert.ok(values.visible, 'Dock does not cover the download control')
    assert.ok(values.height >= 44)
    report.responsive.push({ locale, state, width, ...values })
    if ([1440, 390, 320].includes(width)) await page.screenshot({ path: join(evidence, `${locale}-export-${state}-${width}.png`), fullPage: true })
  }
}

try {
  await page.goto('about:blank')
  const picture = async (width, height, type, index = 0, alpha = false) => {
    const value = await page.evaluate(async ({ width, height, type, index, alpha }) => {
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
      const drawing = canvas.getContext('2d')
      const colors = ['#e12d2d', '#23aa4b', '#285fe1', '#f0be1e']
      for (let corner = 0; corner < 4; corner++) {
        const x = corner % 2 * width / 2, y = Math.floor(corner / 2) * height / 2
        drawing.fillStyle = colors[(corner + index) % 4]; drawing.fillRect(x, y, width / 2, height / 2)
        drawing.fillStyle = '#101010'; drawing.font = `bold ${Math.round(Math.min(width, height) / 10)}px sans-serif`
        // Keep all direction labels outside the transparent center cutout.
        drawing.fillText(['TL', 'TR', 'BL', 'BR'][corner] + ' ' + (index + 1), x + width * .04, corner < 2 ? height * .16 : height * .94)
      }
      if (alpha) drawing.clearRect(width * .35, height * .35, width * .3, height * .3)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, type, .95))
      const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()))
      canvas.width = 0; canvas.height = 0
      return bytes
    }, { width, height, type, index, alpha })
    return Buffer.from(value)
  }
  const sizes = [[640, 360], [360, 640], [400, 400], [600, 450], [450, 600]]
  const formats = ['image/jpeg', 'image/png', 'image/png', 'image/jpeg', 'image/webp']
  const files = []
  for (let i = 0; i < sizes.length; i++) files.push(save(`private-print-pdf-${i}.${formats[i].split('/')[1]}`, await picture(...sizes[i], formats[i], i, i === 2 || i === 4)))
  const jpegs = []
  for (let i = 0; i < 4; i++) jpegs.push(save(`private-print-pdf-photo-${i}.jpg`, await picture(...sizes[i], 'image/jpeg', i)))
  const batch = []
  for (let i = 0; i < 20; i++) batch.push(save(`private-print-pdf-batch-${i}.${formats[i % 5].split('/')[1]}`, await picture(...sizes[i % 5], formats[i % 5], i, i % 5 === 2 || i % 5 === 4)))
  const highResolution = []
  for (const [i, [width, height, type]] of [[0, [3600, 2400, 'image/jpeg']], [1, [2400, 3600, 'image/png']], [2, [3200, 2400, 'image/webp']]]) {
    highResolution.push(save(`private-print-pdf-large-${i}.${type.split('/')[1]}`, await picture(width, height, type, i, i !== 0)))
  }
  const profile = readFileSync(resolve('app/processing/smart-print/fixtures/linear-rgb.icc'))
  const profileData = Buffer.concat([Buffer.from('ICC_PROFILE\0\x01\x01', 'binary'), profile])
  const profileHeader = Buffer.alloc(4)
  profileHeader[0] = 0xff; profileHeader[1] = 0xe2; profileHeader.writeUInt16BE(profileData.length + 2, 2)
  const jpegBytes = readFileSync(jpegs[0]), pngBytes = readFileSync(files[2])
  const profiledJpeg = Buffer.concat([jpegBytes.subarray(0, 2), profileHeader, profileData, jpegBytes.subarray(2)])
  const iccp = pngChunk('iCCP', Buffer.concat([Buffer.from('Linear RGB\0\0', 'binary'), deflateSync(profile)]))
  const gamma = Buffer.alloc(4); gamma.writeUInt32BE(100000)
  const gammaChunk = pngChunk('gAMA', gamma)
  const colorCases = [
    ['profiled-jpeg', save('private-print-pdf-linear.jpg', profiledJpeg)],
    ['profiled-transparent-png', save('private-print-pdf-linear.png', Buffer.concat([pngBytes.subarray(0, 33), iccp, pngBytes.subarray(33)]))],
    ['gamma-png', save('private-print-pdf-gamma.png', Buffer.concat([pngBytes.subarray(0, 33), gammaChunk, pngBytes.subarray(33)]))],
    ['cmyk-jpeg', resolve('app/processing/smart-print/fixtures/cmyk.jpg')],
  ]
  await open()
  for (const [name, file] of colorCases) {
    await add([file]); await mode(1)
    await download('color-' + name)
    const result = report.cases.at(-1)
    assert.equal(result.after.conversions - result.before.conversions, 1, 'Color conversion uses one full-resolution Canvas per source')
    await clear()
  }
  await open(); await add(jpegs); await mode(4)
  await download('A-four-jpeg')
  await clear(); await add([...files, ...jpegs, files[2]])
  await download('B-ten-images-three-pages')
  await clear(); await add(batch); await mode(6)
  await download('MVP-B-twenty-images-four-pages')
  const counts = await page.evaluate(() => ({ reads: window.__printPdf.reads, decodes: window.__printPdf.decodes, created: window.__printPdf.created, conversions: window.__printPdf.conversions }))
  await mode(4); await mode('auto'); await page.locator('.smart-print-rotate').first().click()
  await page.locator('.smart-print-down').first().click(); await mode(6)
  const afterEdits = await page.evaluate(() => ({ reads: window.__printPdf.reads, decodes: window.__printPdf.decodes, created: window.__printPdf.created, conversions: window.__printPdf.conversions }))
  assert.deepEqual(afterEdits, counts, 'DPI/layout/order/rotation updates reuse source resources')
  report.cases.push({ name: 'twenty-image-editing-resource-stability', before: counts, after: afterEdits, status: 'passed' })
  await clear(); await add(highResolution); await mode('auto')
  await download('MVP-large-full-resolution-mixed')
  await clear(); await add([...files, ...files]); await mode('auto')
  await download('MVP-C-ten-mixed-auto-portrait')
  await page.locator('.smart-print-orientation label').filter({ hasText: smartPrintCopy.en.ui.landscape }).click()
  await download('MVP-C-ten-mixed-auto-landscape')
  await page.locator('.smart-print-orientation label').filter({ hasText: smartPrintCopy.en.ui.portrait }).click()
  await clear(); await add([...files, files[0]])
  await page.locator('.smart-print-up').last().click()
  await page.locator('.smart-print-rotate').nth(0).click()
  await page.locator('.smart-print-rotate').nth(2).click(); await page.locator('.smart-print-rotate').nth(2).click()
  await download('MVP-D-six-reordered-and-rotated-auto')
  await clear(); await add([files[0]]); await mode(1)
  const oneDpi = Number(await page.locator('[data-image-dpi]').getAttribute('data-image-dpi'))
  await mode(4)
  assert.ok(Number(await page.locator('[data-image-dpi]').getAttribute('data-image-dpi')) > oneDpi)
  await mode(1)
  await page.locator('.smart-print-measurements input').first().fill('0')
  await page.locator('[data-small-margin]').waitFor()
  await download('MVP-E-low-dpi-zero-margin')
  await page.locator('.smart-print-measurements input').first().fill('10')
  await clear(); await add(files)
  await mode('auto')
  await download('C-auto-portrait')
  await page.locator('.smart-print-orientation label').filter({ hasText: smartPrintCopy.en.ui.landscape }).click()
  await download('C-auto-landscape')
  await clear(); await add([jpegs[0]])
  await page.locator('.smart-print-orientation label').filter({ hasText: smartPrintCopy.en.ui.portrait }).click()
  for (const angle of [0, 90, 180, 270]) {
    await download('D-rotation-' + angle)
    await page.locator('.smart-print-rotate').click()
  }
  const jpeg = readFileSync(jpegs[0])
  for (const orientation of [2, 3, 4, 5, 6, 7, 8]) {
    const exif = Buffer.from([69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0, 0, 0, 0, 0])
    const file = save(`private-print-pdf-exif-${orientation}.jpg`, Buffer.concat([jpeg.subarray(0, 2), Buffer.from([255, 225, 0, exif.length + 2]), exif, jpeg.subarray(2)]))
    await clear(); await add([file])
    if (orientation === 6) await page.locator('.smart-print-rotate').click()
    await download('D-exif-' + orientation + (orientation === 6 ? '-plus-90' : ''))
  }
  await clear(); await add(files); await mode(4)
  await page.locator('.smart-print-rotate').first().click()
  const manual = await download('E-mixed-transparency-two-pages')
  const output = resolve('output/pdf/smart-print-review.pdf')
  mkdirSync(resolve('output/pdf'), { recursive: true }); writeFileSync(output, readFileSync(manual)); report.reviewPdf = output

  const snapshot = await capture('snapshot')
  await page.evaluate(() => { window.__printPdf.paused = true })
  const event = nextDownload(), priorDownloads = report.downloads
  await clickDownload()
  await page.waitForFunction(() => window.__printPdf.pending.length > 0)
  await page.locator('[data-download-pdf]').evaluate(button => { button.click(); button.click() })
  await page.locator('.smart-print-rotate').first().click()
  await page.locator('.smart-print-down').first().click()
  await page.locator('.smart-print-remove').last().click()
  await page.evaluate(() => window.__printPdf.resume())
  const file = await event, path = join(evidence, 'snapshot.pdf')
  await file.saveAs(path); await checkPdf(path, snapshot, 'snapshot')
  assert.equal(report.downloads, priorDownloads + 1)
  report.cases.push({ name: 'snapshot-during-edit-delete-no-concurrent-export', status: 'passed' })

  await clear(); await add([files[4]]); await mode(1)
  const languageSnapshot = await capture('language-during-export')
  await page.evaluate(() => { window.__printPdf.paused = true })
  const languageDownload = nextDownload()
  await clickDownload()
  await page.waitForFunction(() => window.__printPdf.pending.length > 0)
  await page.getByRole('button', { name: 'Language: English', exact: true }).click()
  await page.getByRole('menuitem', { name: supportedLocales.find(locale => locale.code === 'es').name, exact: true }).click()
  await page.waitForURL(`**/es/${slug}`)
  await page.getByRole('heading', { name: heading('es'), exact: true }).waitFor()
  assert.equal(await page.locator('.smart-print-image').count(), 1)
  assert.equal(await page.locator('.smart-print-export').getAttribute('aria-busy'), 'true')
  assert.equal(await page.locator('[data-download-pdf]').isDisabled(), true)
  await page.evaluate(() => window.__printPdf.resume())
  const languageFile = await languageDownload, languagePath = join(evidence, 'language-during-export.pdf')
  await languageFile.saveAs(languagePath)
  await page.locator('.smart-print-export [role=status]').getByText(smartPrintCopy.es.ui.pdfDownloaded, { exact: true }).waitFor()
  await checkPdf(languagePath, languageSnapshot, 'language-during-export')
  report.cases.push({ name: 'language-switch-keeps-in-flight-export-and-localizes-result', status: 'passed' })

  for (const { code } of supportedLocales) {
    await open(code); await responsive(code, 'initial'); await add([files[4]])
    const copy = smartPrintCopy[code].ui
    // Force one real Canvas allocation failure, verify recovery without losing the file.
    await page.evaluate(() => { window.__printPdf.getContext = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = () => null })
    await clickDownload()
    await page.locator('.smart-print-export [role=alert]').getByText(copy.pdfTooLarge, { exact: true }).waitFor()
    await responsive(code, 'failed')
    assert.equal(await page.locator('.smart-print-image').count(), 1)
    await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = window.__printPdf.getContext; window.__printPdf.paused = true })
    const event = nextDownload()
    await clickDownload()
    await page.waitForFunction(() => window.__printPdf.pending.length > 0)
    await responsive(code, 'generating')
    await page.evaluate(() => window.__printPdf.resume())
    const result = await event, retryPath = join(evidence, `retry-${code}.pdf`)
    await result.saveAs(retryPath)
    await page.locator('.smart-print-export [role=status]').getByText(copy.pdfDownloaded, { exact: true }).waitFor()
    await responsive(code, 'success')
    const retrySnapshot = await capture(`retry-${code}`, code)
    await checkPdf(retryPath, retrySnapshot, `retry-${code}`)
    await page.evaluate(() => { window.__printPdf.paused = true })
    const beforeCancel = report.downloads
    await clickDownload()
    await page.waitForFunction(() => window.__printPdf.pending.length > 0)
    await page.locator('.smart-print-export button').nth(1).click()
    await page.evaluate(() => window.__printPdf.resume())
    assert.equal(await page.locator('.smart-print-image').count(), 1)
    assert.equal(await page.locator('[data-download-pdf]').isEnabled(), true)
    assert.equal(report.downloads, beforeCancel)
    await page.locator('.tool-page-breadcrumb a').click()
    await page.waitForURL(`**/${code}/document-tools`)
    assert.equal(await page.evaluate(() => window.__printPdf.urls.size), 0, 'SPA unmount releases source, decoder and download URLs')
    report.cases.push({ name: `${code}-download-error-retry-loading-cancel-resources`, status: 'passed' })
  }
  assert.equal(await page.evaluate(() => window.__printPdf.printed), 0)
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('private-print-pdf'))), false)
  assert.deepEqual(report.errors, []); assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.privateRequests, []); assert.deepEqual(report.mutations, [])
  report.status = 'passed'
}
catch (error) {
  report.status = 'failed'; report.failure = error.stack
  await page.screenshot({ path: join(evidence, 'pdf-failure.png'), fullPage: true }).catch(() => {})
  throw error
}
finally {
  writeFileSync(join(evidence, 'pdf-report.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
  console.log(JSON.stringify({ status: report.status, cases: report.cases.length, comparisons: report.comparisons.length, responsive: report.responsive.length, evidence, failure: report.failure }, null, 2))
}
