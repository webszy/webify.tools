import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, truncateSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { PDFDocument, PDFName, degrees, rgb } from 'pdf-lib'
import { chromium } from 'playwright-core'
import { pdfImageTools, pdfImageUi } from '../app/i18n/pdf-image.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-pdf-image-evidence')
const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath: chrome })
const context = await browser.newContext({ acceptDownloads: true })
// The site's existing analytics is unrelated to conversion and can change its network endpoints.
await context.route('https://www.googletagmanager.com/gtag/js?*', route => route.fulfill({ contentType: 'application/javascript', body: '' }))
const page = await context.newPage()
const report = { browser: browser.version(), origin, passed: [], layout: [], requests: [], pageErrors: [], consoleErrors: [] }
mkdirSync(evidence, { recursive: true })
const oversized = join(evidence, 'oversized.pdf')
const routeFor = (tool, locale = 'en') => `/${locale}/document-tools/${tool}`
const input = () => page.locator('.converter input[type=file]')
const output = () => page.locator('.converter-output a[download]')
const pdfOptions = () => page.locator('.converter-controls select')
const waitReady = kind => page.getByRole('button', { name: pdfImageUi.en[kind].convert }).waitFor()
context.on('request', (request) => {
  const url = new URL(request.url())
  const privateData = /local-conversion-fixture/i.test(`${request.url()}${request.postData() ?? ''}`)
  if ((url.protocol === 'http:' || url.protocol === 'https:') && (url.origin !== origin || !['GET', 'HEAD'].includes(request.method()) || privateData)) {
    report.requests.push({ url: url.origin + url.pathname, method: request.method(), privateData })
  }
})
page.on('pageerror', error => report.pageErrors.push(error.message))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })

async function open(tool, locale = 'en') {
  const response = await page.goto(origin + routeFor(tool, locale))
  assert.equal(response.status(), 200, response.url())
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  assert.equal(await page.locator('h1').textContent(), pdfImageTools[locale][tool].content.heading)
  assert.equal(await page.locator('meta[name=description]').getAttribute('content'), pdfImageTools[locale][tool].seoDescription)
  assert.ok((await page.locator('link[rel=canonical]').getAttribute('href')).endsWith(routeFor(tool, locale)))
}

async function download() {
  try { await output().waitFor({ timeout: 12_000 }) }
  catch (cause) { throw new Error(await page.locator('.converter').innerText(), { cause }) }
  const pending = page.waitForEvent('download')
  await output().click()
  const link = await pending
  return { name: link.suggestedFilename(), bytes: readFileSync(await link.path()) }
}

async function pdfFixture(sizes) {
  const pdf = await PDFDocument.create()
  for (const [width, height, rotation = 0] of sizes) {
    const pdfPage = pdf.addPage([width, height])
    pdfPage.setRotation(degrees(rotation))
    pdfPage.drawRectangle({ x: 5, y: 5, width: 40, height: 25, color: rgb(0.2, 0.3, 0.9) })
  }
  return { name: 'local-conversion-fixture.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }
}

function encryptedPdf() {
  const key = '00'.repeat(32)
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << >> >>',
    `<< /Filter /Standard /V 1 /R 2 /O <${key}> /U <${key}> /P -4 >>`,
  ]
  let data = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = data.length
    data += `${index + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const start = data.length
  data += 'xref\n0 5\n0000000000 65535 f \n'
  data += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')
  data += `trailer\n<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>\nstartxref\n${start}\n%%EOF\n`
  return { name: 'locked.pdf', mimeType: 'application/pdf', buffer: Buffer.from(data) }
}

async function makeImage(mimeType, width, height, color) {
  const base64 = await page.evaluate(({ mimeType, width, height, color }) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = color
    ctx.fillRect(0, 0, width / 2, height)
    return canvas.toDataURL(mimeType).split(',')[1]
  }, { mimeType, width, height, color })
  return Buffer.from(base64, 'base64')
}

function rotatedJpeg(bytes) {
  // A little-endian TIFF IFD containing EXIF Orientation 6 (90° clockwise).
  const app1 = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  return Buffer.concat([bytes.subarray(0, 2), app1, bytes.subarray(2)])
}

function pageSizes(pdf) {
  return pdf.getPages().map(pdfPage => {
    const { width, height } = pdfPage.getSize()
    return [width, height]
  })
}

async function layout(tool, locale, width, stage) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${tool} ${locale} ${width} ${stage} overflow`)
  const picker = page.locator('.file-picker-well')
  if (await picker.isVisible()) {
    const box = await picker.boundingBox()
    assert.ok(box.width <= 961, `Picker width ${box.width}`)
    assert.ok(Math.abs(box.x - (width - box.x - box.width)) < 12, 'The picker is horizontally centered')
  }
  report.layout.push({ tool, locale, width, stage })
}

async function expectAlert(text) {
  await page.locator('.converter [role=alert]').filter({ hasText: text }).waitFor()
}

try {
  await open('pdf-to-image')
  const single = await pdfFixture([[144, 72]])
  const mixed = await pdfFixture([[72, 144], [288, 144], [144, 72, 90]])
  const largePage = await pdfFixture([[2000, 4200]])
  const png = { name: 'local-conversion-fixture-transparent.png', mimeType: 'image/png', buffer: await makeImage('image/png', 120, 80, '#ff2233') }
  const webp = { name: 'local-conversion-fixture-wide.webp', mimeType: 'image/webp', buffer: await makeImage('image/webp', 200, 100, '#2266ff') }
  const jpeg = { name: 'local-conversion-fixture-rotate.jpg', mimeType: 'image/jpeg', buffer: rotatedJpeg(await makeImage('image/jpeg', 110, 65, '#22ff66')) }

  await input().setInputFiles(single)
  await waitReady('pdf')
  await page.getByRole('button', { name: 'Convert to images' }).click()
  const one = await download()
  assert.equal(one.name, 'local-conversion-fixture-page-001.png')
  assert.deepEqual([one.bytes.readUInt32BE(16), one.bytes.readUInt32BE(20)], [300, 150])

  await pdfOptions().nth(1).selectOption('jpg')
  await pdfOptions().nth(2).selectOption('high')
  assert.equal(await page.locator('input[type=range]').inputValue(), '90')
  await page.locator('input[type=range]').fill('82')
  await page.getByRole('button', { name: 'Convert to images' }).click()
  const jpg = await download()
  assert.equal(jpg.name, 'local-conversion-fixture-page-001.jpg')
  const jpgPixels = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = 'data:image/jpeg;base64,' + base64
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    return { dimensions: [image.naturalWidth, image.naturalHeight], white: [...ctx.getImageData(0, 0, 1, 1).data] }
  }, jpg.bytes.toString('base64'))
  assert.deepEqual(jpgPixels, { dimensions: [432, 216], white: [255, 255, 255, 255] })
  report.passed.push('Single-page PNG/JPG, DPI, filename, quality and white JPEG background')

  await page.getByRole('button', { name: 'Replace or reset' }).click()
  await input().setInputFiles(mixed)
  await waitReady('pdf')
  await page.getByRole('button', { name: 'Convert to images' }).click()
  const zip = await download()
  assert.equal(zip.name, 'local-conversion-fixture-images.zip')
  const entries = unzipSync(zip.bytes)
  assert.deepEqual(Object.keys(entries), [1, 2, 3].map(index => `local-conversion-fixture-page-00${index}.png`))
  assert.deepEqual(Object.values(entries).map(bytes => {
    const buffer = Buffer.from(bytes)
    return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)]
  }), [[150, 300], [600, 300], [150, 300]])
  await pdfOptions().first().selectOption('selected')
  await page.getByRole('checkbox', { name: 'Page 3' }).check()
  await page.getByRole('checkbox', { name: 'Page 1' }).check()
  await page.getByRole('button', { name: 'Convert to images' }).click()
  const selected = unzipSync((await download()).bytes)
  assert.deepEqual(Object.keys(selected), [1, 3].map(index => `local-conversion-fixture-page-00${index}.png`))
  report.passed.push('All or selected pages, valid ZIP order, landscape and rotated PDF pages')

  await page.getByRole('button', { name: 'Replace or reset' }).click()
  await input().setInputFiles(largePage)
  await waitReady('pdf')
  await pdfOptions().nth(2).selectOption('print')
  await page.getByRole('button', { name: 'Convert to images' }).click()
  await page.getByText('Resolution was reduced on 1 page(s)', { exact: false }).waitFor()
  const reduced = (await download()).bytes
  assert.ok(reduced.readUInt32BE(16) <= 4096 && reduced.readUInt32BE(20) === 4096)
  await page.getByRole('button', { name: 'Convert to images' }).click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByText(pdfImageUi.en.cancelled).waitFor()
  await page.getByRole('button', { name: 'Replace or reset' }).click()
  await input().setInputFiles(encryptedPdf())
  await expectAlert(pdfImageUi.en.errors.password)
  await input().setInputFiles({ name: 'damaged.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n') })
  await expectAlert(pdfImageUi.en.errors.invalidPdf)
  writeFileSync(oversized, single.buffer)
  truncateSync(oversized, 50 * 1024 * 1024 + 1)
  await input().setInputFiles(oversized)
  await page.locator('.file-picker-error').filter({ hasText: /too large/i }).waitFor()
  unlinkSync(oversized)
  await input().setInputFiles(single)
  await waitReady('pdf')
  report.passed.push('Resolution fallback, cancel/retry, encrypted/damaged/oversized PDF and same-file reselection')

  await page.locator('.converter-switch a').click()
  await page.waitForURL('**/document-tools/image-to-pdf')
  await input().setInputFiles([png, jpeg, webp])
  await page.waitForFunction(() => document.querySelectorAll('.image-list li').length === 3 && !document.querySelector('.image-grip:disabled'))
  await page.getByText('65 × 110 px').waitFor()
  await page.locator('.image-grip').last().hover()
  await page.mouse.down()
  await page.locator('.image-list li').first().hover({ position: { x: 100, y: 10 } })
  await page.locator('.image-list li').first().hover({ position: { x: 110, y: 12 } })
  await page.mouse.up()
  assert.ok((await page.locator('.image-list li').first().textContent()).includes(webp.name))
  await page.getByRole('button', { name: 'Create PDF' }).click()
  let exported = await download()
  assert.equal(exported.name, 'images.pdf')
  let pdf = await PDFDocument.load(exported.bytes)
  const a4 = pageSizes(pdf)
  assert.deepEqual(a4.map(dimensions => dimensions.map(Math.round)), [[842, 595], [842, 595], [595, 842]])
  const alphaMasks = pdf.context.enumerateIndirectObjects().filter(([, stream]) => stream.dict?.has(PDFName.of('SMask')))
  assert.ok(alphaMasks.length >= 2, 'PNG and WebP retain their transparency masks')

  await page.locator('.converter-controls select').first().selectOption('letter')
  await page.locator('.converter-controls select').last().selectOption('10')
  await page.getByRole('button', { name: 'Create PDF' }).click()
  pdf = await PDFDocument.load((await download()).bytes)
  assert.deepEqual(pageSizes(pdf), [[792, 612], [792, 612], [612, 792]])

  await page.locator('.converter-controls select').first().selectOption('fit')
  await page.getByRole('button', { name: 'Create PDF' }).click()
  exported = await download()
  pdf = await PDFDocument.load(exported.bytes)
  const natural = [[150, 75], [90, 60], [48.75, 82.5]]
  const margin = 20 * 72 / 25.4
  pageSizes(pdf).forEach((dimensions, i) => dimensions.forEach((value, j) => assert.ok(Math.abs(value - natural[i][j] - margin) < 0.00001)))
  assert.match(exported.bytes.toString(), /^%PDF-/)
  await page.getByRole('button', { name: /Remove .*transparent/ }).click()
  assert.equal(await page.locator('.image-list li').count(), 2)
  await page.getByRole('button', { name: 'Clear all' }).click()
  await input().setInputFiles([{ ...png, buffer: Buffer.from('broken') }])
  await expectAlert(pdfImageUi.en.errors.invalidImage)
  await input().setInputFiles(png)
  await page.getByRole('button', { name: 'Create PDF' }).click()
  assert.equal((await download()).name, 'local-conversion-fixture-transparent.pdf')
  report.passed.push('Drag reorder, A4/Letter/Fit dimensions, margin, EXIF, PNG/WebP alpha, remove, clear and recover')

  await page.setViewportSize({ width: 1440, height: 980 })
  await page.getByRole('button', { name: /language.*english/i }).click()
  await page.getByRole('menuitem', { name: '日本語' }).click()
  await page.waitForURL('**/ja/document-tools/image-to-pdf')
  await page.getByRole('heading', { name: pdfImageTools.ja['image-to-pdf'].content.heading }).waitFor()
  report.passed.push('Language menu preserves the tool route')

  for (const [locale, localTools] of Object.entries(pdfImageTools)) {
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 980 })
      for (const tool of Object.keys(localTools)) {
        const kind = tool === 'pdf-to-image' ? 'pdf' : 'image'
        const localCopy = pdfImageUi[locale]
        await open(tool, locale)
        await layout(tool, locale, width, 'initial')
        const file = kind === 'pdf' ? single : { ...png, name: 'a'.repeat(175) + '.png' }
        await input().setInputFiles(file)
        await page.waitForFunction(() => document.querySelector('.converter button.tool-page-button-primary:not([disabled])'))
        const processing = await page.evaluate(() => new Promise((resolve) => {
          const workspace = document.querySelector('.converter')
          const observer = new MutationObserver(() => {
            const status = workspace.querySelector('.converter-progress span')
            if (!status) return
            observer.disconnect()
            resolve({ text: status.textContent, fits: document.documentElement.scrollWidth <= innerWidth + 1 })
          })
          observer.observe(workspace, { childList: true, subtree: true })
          workspace.querySelector('button.tool-page-button-primary').click()
        }))
        const converting = localCopy.converting.replace('{done}', '0').replace('{total}', '1')
        assert.deepEqual(processing, { text: converting, fits: true })
        report.layout.push({ tool, locale, width, stage: 'processing' })
        await output().waitFor()
        await layout(tool, locale, width, 'success')
        if (locale === 'en' || width === 320) await page.screenshot({ path: join(evidence, `${tool}-${locale}-${width}.png`), fullPage: true })
        await page.getByRole('button', { name: kind === 'pdf' ? localCopy.pdf.reset : localCopy.image.clear }).click()
        await input().setInputFiles({ ...file, buffer: Buffer.from('broken') })
        await expectAlert(kind === 'pdf' ? localCopy.errors.invalidPdf : localCopy.errors.invalidImage)
        await layout(tool, locale, width, 'error')
      }
    }
  }
  const unexpected = report.requests.filter(request => request.privateData
    || !(request.method === 'GET' && request.url === 'https://www.googletagmanager.com/gtag/js'))
  assert.deepEqual(unexpected, [], 'Conversion must not send files, filenames or unexpected network requests')
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.consoleErrors, [])
}
finally {
  writeFileSync(join(evidence, 'chrome.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(join(evidence, 'chrome.json'))
  await browser.close()
}
