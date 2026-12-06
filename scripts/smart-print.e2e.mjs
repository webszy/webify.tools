import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { decode, encode } from 'fast-png'
import { supportedLocales } from '../app/config/locales.ts'
import { printToolsCopy } from '../app/i18n/print-tools.ts'
import { smartPrintCopy } from '../app/i18n/smart-print.ts'
import { calculatePrintLayout } from '../app/utils/print-layout/index.ts'
import { homeCategories } from '../app/data/home-categories.ts'

const origin = process.argv[2] ?? 'http://localhost:3001'
const slug = process.argv[4] ?? 'print-multiple-images-on-one-page'
const heading = locale => printToolsCopy[locale][slug]?.name ?? smartPrintCopy[locale].ui.heading
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-smart-print-evidence')
const directory = mkdtempSync(join(tmpdir(), 'webify-smart-print-fixtures-'))
mkdirSync(evidence, { recursive: true })
const report = { browser: 'Google Chrome', slug, cases: [], geometry: [], responsive: [], screenshots: [], errors: [], consoleErrors: [], privateRequests: [], mutations: [], externalRequests: [] }
const save = (name, bytes) => { const path = join(directory, name); writeFileSync(path, bytes); return path }
function png(width, height) {
  const data = new Uint8Array(width * height * 4)
  const colors = [[225, 45, 45, 255], [35, 170, 75, 255], [40, 95, 225, 255], [240, 190, 30, 255]]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(colors[(y >= height / 2 ? 2 : 0) + (x >= width / 2 ? 1 : 0)], (y * width + x) * 4)
  }
  return Buffer.from(encode({ width, height, channels: 4, data }))
}
const sizes = [[1920, 1080], [1080, 1920], [1000, 1000], [1200, 900], [900, 1200]]
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
await context.route('**/*', async route => {
  const request = route.request()
  const url = new URL(request.url())
  if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) {
    report.externalRequests.push({ url: request.url(), method: request.method() })
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  }
  else await route.continue()
})
context.on('request', request => {
  const value = request.url() + (request.postData() ?? '')
  if (value.includes('private-smart-print')) report.privateRequests.push({ url: request.url(), method: request.method() })
  if (!['GET', 'HEAD'].includes(request.method())) report.mutations.push({ url: request.url(), method: request.method() })
})
await context.addInitScript(() => {
  const resources = { urls: new Set(), created: 0, reads: 0, decodes: 0, paused: false, pending: [] }
  const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = file => { const url = create(file); resources.urls.add(url); resources.created++; return url }
  URL.revokeObjectURL = url => { resources.urls.delete(url); revoke(url) }
  const read = Blob.prototype.arrayBuffer
  Blob.prototype.arrayBuffer = async function () {
    if (this instanceof File) {
      resources.reads++
      if (resources.paused) await new Promise(resolve => resources.pending.push(resolve))
    }
    return read.call(this)
  }
  const NativeImage = Image
  window.Image = class extends NativeImage {
    get src() { return super.src }
    set src(value) {
      if (resources.urls.has(value)) resources.decodes++
      super.src = value
    }
  }
  resources.resume = () => { resources.paused = false; for (const resolve of resources.pending.splice(0)) resolve() }
  window.__smartPrintResources = resources
})
const page = await context.newPage()
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })
page.on('dialog', async dialog => { report.errors.push('Unexpected dialog: ' + dialog.message()); await dialog.dismiss() })
const picture = async (width, height, type) => {
  const encoded = await page.evaluate(({ width, height, type }) => {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
    const drawing = canvas.getContext('2d')
    const colors = ['#e12d2d', '#23aa4b', '#285fe1', '#f0be1e']
    for (let index = 0; index < 4; index++) { drawing.fillStyle = colors[index]; drawing.fillRect(index % 2 * width / 2, Math.floor(index / 2) * height / 2, width / 2, height / 2) }
    return canvas.toDataURL(type).split(',')[1]
  }, { width, height, type })
  return Buffer.from(encoded, 'base64')
}
const count = () => page.locator('.smart-print-image').count()
async function waitCount(expected) { await page.waitForFunction(expected => document.querySelectorAll('.smart-print-image').length === expected, expected) }
async function ready() { await page.waitForFunction(() => !document.querySelector('.smart-print-reading')) }
async function pageCount(expected) {
  await page.waitForFunction(expected => Number(document.querySelector('[data-page-count]')?.textContent.replace(/\D/g, '')) === expected, expected)
}
const stats = () => page.evaluate(() => ({ reads: window.__smartPrintResources.reads, decodes: window.__smartPrintResources.decodes, created: window.__smartPrintResources.created }))
async function responsive(locale, state, screenshot = false) {
  for (const width of [1440, 1280, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 })
    if (state === 'loaded') {
      const copy = smartPrintCopy[locale].ui
      for (const [grid, pages] of [[6, 1], [4, 2]]) {
        await page.locator('.smart-print-modes label').filter({ hasText: copy.perPage.replace('{count}', grid) }).click()
        await pageCount(pages)
      }
      const field = page.locator('.smart-print-measurements input').first()
      await field.click()
      assert.equal(await field.evaluate(element => {
        const bounds = element.getBoundingClientRect()
        return document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2) === element
      }), true, 'Dock does not cover the focused control')
      await page.evaluate(() => scrollTo(0, 0))
    }
    const values = await page.evaluate(() => {
      const workspace = document.querySelector('.smart-print-workspace').getBoundingClientRect()
      const input = document.querySelector('.smart-print-input').getBoundingClientRect()
      const settings = document.querySelector('.smart-print-settings').getBoundingClientRect()
      const preview = document.querySelector('.print-preview').getBoundingClientRect()
      return { scrollWidth: document.documentElement.scrollWidth, width: innerWidth, workspace: { width: workspace.width, center: workspace.x + workspace.width / 2 }, input: { x: input.x, y: input.y }, settings: { x: settings.x, y: settings.y }, preview: { x: preview.x, y: preview.y } }
    })
    assert.ok(values.scrollWidth <= width + 1, `${locale}/${state}/${width} horizontal overflow: ${values.scrollWidth}`)
    assert.ok(values.workspace.width <= 960.1)
    assert.ok(Math.abs(values.workspace.center - width / 2) < 2)
    assert.ok(values.settings.y > values.input.y, 'Settings follow the image list')
    if (width < 768) assert.ok(values.preview.y > values.settings.y, 'Mobile stacks the preview after settings')
    else assert.ok(values.preview.x > values.input.x, 'Desktop/tablet shows preview to the right')
    if (state === 'loaded') {
      await previewMatches({ mode: 4 })
      const lastId = await page.locator('.smart-print-image').last().getAttribute('data-image-id')
      const last = page.locator(`[data-image-id="${lastId}"]`)
      assert.equal(await last.locator('.smart-print-down').isDisabled(), true)
      await last.locator('.smart-print-up').click()
      await last.locator('.smart-print-down').click()
      const next = page.getByRole('button', { name: smartPrintCopy[locale].ui.nextPage, exact: true })
      await next.click()
      await previewMatches({ mode: 4, pageIndex: 1 })
      const previous = page.getByRole('button', { name: smartPrintCopy[locale].ui.previousPage, exact: true })
      await previous.click()
      await previewMatches({ mode: 4 })
      await page.evaluate(() => scrollTo(0, 0))
    }
    report.responsive.push({ locale, state, width, ...values })
    if (screenshot) {
      const path = join(evidence, `${locale}-${state}-${width}.png`)
      await page.screenshot({ path, fullPage: true }); report.screenshots.push(path)
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  if (locale === 'en' && state === 'loaded') {
    const path = join(evidence, 'overview-desktop.png')
    await page.setViewportSize({ width: 1440, height: 1400 })
    await page.screenshot({ path, fullPage: true })
    report.screenshots.push(path)
    await page.setViewportSize({ width: 1440, height: 1000 })
  }
}

async function previewMatches({ mode = 'auto', orientation = 'portrait', marginMm = 10, gapMm = 5, pageIndex = 0 } = {}) {
  const images = await page.locator('.smart-print-image').evaluateAll(rows => rows.map(row => {
    const [widthPx, heightPx] = row.querySelector('[data-image-dimensions]').textContent.match(/\d+/g).map(Number)
    return { id: row.dataset.imageId, widthPx, heightPx, rotation: Number(row.dataset.rotation) }
  }))
  const common = { images, paper: 'A4', orientation, marginMm, gapMm }
  const result = calculatePrintLayout(mode === 'auto' ? { ...common, mode: 'auto' } : { ...common, mode: 'grid', grid: mode })
  const expected = result.pages[pageIndex]
  assert.ok(expected)
  await page.locator('[data-print-paper]').waitFor()
  const actual = await page.locator('[data-print-paper]').evaluate(svg => {
    const rect = svg.getBoundingClientRect()
    return { viewBox: svg.getAttribute('viewBox'), width: rect.width, height: rect.height, items: Array.from(svg.querySelectorAll('image')).map(image => {
      const bounds = image.getBoundingClientRect()
      return { id: image.dataset.previewImageId, x: bounds.x - rect.x, y: bounds.y - rect.y, width: bounds.width, height: bounds.height }
    }) }
  })
  assert.equal(actual.viewBox, `0 0 ${expected.widthMm} ${expected.heightMm}`)
  assert.ok(Math.abs(actual.width / actual.height - expected.widthMm / expected.heightMm) < .001, 'Physical A4 aspect ratio')
  assert.deepEqual(actual.items.map(item => item.id), expected.items.map(item => item.imageId))
  const scale = actual.width / expected.widthMm
  for (const [index, item] of expected.items.entries()) {
    const rendered = actual.items[index]
    for (const [field, value] of [['x', item.xMm], ['y', item.yMm], ['width', item.widthMm], ['height', item.heightMm]]) {
      assert.ok(Math.abs(rendered[field] - value * scale) < .6, `${field} respects engine millimeters at ${images.find(image => image.id === item.imageId).rotation}°`)
    }
    assert.ok(rendered.x >= marginMm * scale - .6 && rendered.y >= marginMm * scale - .6)
    assert.ok(rendered.x + rendered.width <= actual.width - marginMm * scale + .6)
    assert.ok(rendered.y + rendered.height <= actual.height - marginMm * scale + .6)
  }
  report.geometry.push({ mode, orientation, pageIndex, images: actual.items.length, width: actual.width, status: 'passed' })
  return expected
}

async function pixelRotation(rotation, id, thumbnail = false) {
  // Sample the rendered sheet, not just its SVG attributes, using asymmetric fixtures.
  const paper = thumbnail ? page.locator(`[data-image-id="${id}"] .smart-print-thumbnail`) : page.locator('[data-print-paper]')
  await paper.evaluate(element => element.scrollIntoView({ block: 'center' }))
  const image = thumbnail ? paper : paper.locator(`[data-preview-image-id="${id}"]`)
  const paperBounds = await paper.boundingBox()
  let imageBounds = await image.boundingBox()
  if (thumbnail) {
    const metadata = await page.locator(`[data-image-id="${id}"]`).evaluate(row => ({
      dimensions: row.querySelector('[data-image-dimensions]').textContent.match(/\d+/g).map(Number),
      rotation: Number(row.dataset.rotation),
    }))
    const [width, height] = metadata.rotation % 180 ? metadata.dimensions.toReversed() : metadata.dimensions
    const scale = Math.min(paperBounds.width / width, paperBounds.height / height)
    imageBounds = { x: paperBounds.x + (paperBounds.width - width * scale) / 2, y: paperBounds.y + (paperBounds.height - height * scale) / 2, width: width * scale, height: height * scale }
  }
  const screenshot = decode(await paper.screenshot())
  if (thumbnail) writeFileSync(join(evidence, `thumbnail-${rotation}.png`), encode(screenshot))
  const coordinates = [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]
  const expected = {
    0: [[225, 45, 45], [35, 170, 75], [40, 95, 225], [240, 190, 30]],
    90: [[40, 95, 225], [225, 45, 45], [240, 190, 30], [35, 170, 75]],
    180: [[240, 190, 30], [40, 95, 225], [35, 170, 75], [225, 45, 45]],
    270: [[35, 170, 75], [240, 190, 30], [225, 45, 45], [40, 95, 225]],
  }[rotation]
  for (const [index, [x, y]] of coordinates.entries()) {
    const pixelX = Math.round((imageBounds.x - paperBounds.x + imageBounds.width * x) * screenshot.width / paperBounds.width)
    const pixelY = Math.round((imageBounds.y - paperBounds.y + imageBounds.height * y) * screenshot.height / paperBounds.height)
    const offset = (pixelY * screenshot.width + pixelX) * screenshot.channels
    const color = Array.from(screenshot.data.slice(offset, offset + 3))
    assert.ok(color.every((channel, component) => Math.abs(channel - expected[index][component]) < 12), `Rendered clockwise rotation ${rotation}° quadrant ${index}: ${color}`)
  }
}

async function editingCases(locale) {
  const copy = smartPrintCopy[locale].ui
  const rows = page.locator('.smart-print-image')
  const order = () => rows.evaluateAll(elements => elements.map(element => element.dataset.imageId))
  const initial = await order(), before = await stats()
  const mode = async value => page.locator('.smart-print-modes label').filter({ hasText: value === 'auto' ? copy.auto : copy.perPage.replace('{count}', value) }).click()
  await mode(4)
  assert.equal(await page.getByRole('button', { name: copy.previousPage, exact: true }).isDisabled(), true)
  assert.equal((await previewMatches({ mode: 4 })).items.length, 4)
  await page.getByRole('button', { name: copy.nextPage, exact: true }).click()
  assert.equal((await previewMatches({ mode: 4, pageIndex: 1 })).items.length, 1)
  assert.equal(await page.getByRole('button', { name: copy.nextPage, exact: true }).isDisabled(), true)
  await page.getByRole('combobox', { name: copy.choosePage, exact: true }).selectOption('0')
  await previewMatches({ mode: 4 })
  const last = page.locator(`[data-image-id="${initial[4]}"]`), first = page.locator(`[data-image-id="${initial[0]}"]`)
  // Keep both drag endpoints visible before Playwright computes mouse coordinates.
  await page.locator('.smart-print-list').evaluate(element => element.scrollIntoView({ block: 'center' }))
  await last.locator('.smart-print-drag').dragTo(first, { targetPosition: { x: 130, y: 8 } })
  assert.deepEqual(await order(), [initial[4], ...initial.slice(0, 4)], 'Native drag moves fifth image before first')
  await previewMatches({ mode: 4 })
  await last.locator('.smart-print-down').focus()
  await page.keyboard.press('Enter')
  assert.deepEqual(await order(), [initial[0], initial[4], ...initial.slice(1, 4)], 'Keyboard Move Down')
  await last.locator('.smart-print-up').focus()
  await page.keyboard.press('Space')
  assert.deepEqual(await order(), [initial[4], ...initial.slice(0, 4)], 'Keyboard Move Up')
  const arrowFocused = selector => last.locator(selector).evaluate(element => document.activeElement === element)
  assert.equal(await arrowFocused('.smart-print-down'), true, 'At the first position focus stays on the moved image, on its enabled reverse arrow')
  for (let index = 1; index < initial.length; index++) {
    await page.keyboard.press('Enter')
    assert.equal((await order())[index], initial[4], 'Consecutive keyboard moves keep acting on the same image')
    assert.equal(await arrowFocused(index === initial.length - 1 ? '.smart-print-up' : '.smart-print-down'), true)
  }
  for (let index = initial.length - 2; index >= 0; index--) {
    await page.keyboard.press('Space')
    assert.equal((await order())[index], initial[4])
    assert.equal(await arrowFocused(index === 0 ? '.smart-print-down' : '.smart-print-up'), true)
  }
  report.cases.push({ locale, case: 'continuous-keyboard-reorder-preserves-focus-at-both-boundaries', status: 'passed' })
  const reordered = await order()
  await last.locator('.smart-print-drag').dragTo(last, { targetPosition: { x: 130, y: 8 } })
  await last.locator('.smart-print-drag').dragTo(page.locator('[data-print-paper]'))
  await last.locator('.smart-print-drag').dragTo(page.locator('.file-picker button'))
  assert.deepEqual(await order(), reordered, 'Self and invalid drops leave order unchanged and never upload files')
  assert.equal(await page.locator('.is-dragging, .drop-before, .drop-after').count(), 0)
  await last.locator('.smart-print-drag').scrollIntoViewIfNeeded()
  const bounds = await last.locator('.smart-print-drag').boundingBox()
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down(); await page.mouse.move(bounds.x + 120, bounds.y + 80, { steps: 10 })
  await page.keyboard.press('Escape'); await page.mouse.up()
  assert.deepEqual(await order(), reordered, 'Cancelled drag preserves order')
  assert.equal(await page.locator('.is-dragging, .drop-before, .drop-after').count(), 0)
  const metadata = await first.locator('[data-image-dimensions]').innerText()
  for (const layoutMode of [4, 'auto']) {
    await mode(layoutMode)
    const start = await previewMatches({ mode: layoutMode })
    for (const rotation of [90, 180, 270, 0]) {
      await first.locator('.smart-print-rotate').click()
      assert.equal(await first.getAttribute('data-rotation'), String(rotation))
      assert.equal(await first.locator('[data-image-dimensions]').innerText(), metadata)
      const result = await previewMatches({ mode: layoutMode })
      if (rotation === 0) assert.deepEqual(result, start, 'Four turns restore the original page')
      if (locale === 'en') await pixelRotation(rotation, initial[0])
      if (locale === 'en') await pixelRotation(rotation, initial[0], true)
    }
  }
  assert.deepEqual(await stats(), before, 'Sorting, turning pages and rotation do not reread, decode or create URLs')
  await mode(1)
  await page.getByRole('combobox', { name: copy.choosePage, exact: true }).selectOption('4')
  await previewMatches({ mode: 1, pageIndex: 4 })
  await mode(4)
  await previewMatches({ mode: 4, pageIndex: 1 })
  await mode(6)
  await previewMatches({ mode: 6 })
  assert.equal(await page.locator('.print-preview-navigation').count(), 0, 'Page selection clamps when page count shrinks')
  await mode(4)
  // Restore initial order so the Step 5 format/settings regression keeps its fixtures.
  await page.locator('.smart-print-list').evaluate(element => element.scrollIntoView({ block: 'center' }))
  await last.locator('.smart-print-drag').dragTo(page.locator(`[data-image-id="${initial[3]}"]`), { targetPosition: { x: 130, y: 100 } })
  assert.deepEqual(await order(), initial)
  await previewMatches({ mode: 4 })
  report.cases.push({ locale, case: 'native-drag-keyboard-order-rotations-pagination-engine-geometry-resource-reuse', status: 'passed' })
}

async function discovery(locale) {
  const target = `/${locale}/${slug}`
  await page.goto(origin + (locale === 'en' ? '/' : `/${locale}/`))
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
  await page.locator(`.tools-home .tool-card[href="${target}"]`).waitFor()
  await page.locator('.home-filters button').nth(homeCategories.findIndex(category => category.id === 'document') + 1).click()
  await page.locator(`.tools-home .tool-card[href="${target}"]`).waitFor()
  await page.locator('.home-filters button').first().click()
  await page.keyboard.press('Meta+k')
  await page.locator('.dockbar-launcher input').fill(printToolsCopy[locale][slug]?.name ?? 'smart print')
  await page.locator(`.dockbar-tool[href="${target}"]`).click()
  await page.waitForURL('**' + target)
  await page.goto(origin + `/${locale}/document-tools`)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
  await page.locator(`.category-page .tool-card[href="${target}"]`).waitFor()
  report.cases.push({ locale, case: 'ready-home-all-document-filter-command-search-category', status: 'passed' })
}

try {
  await page.goto('about:blank')
  const files = [
    save('private-smart-print-landscape.jpg', await picture(1920, 1080, 'image/jpeg')),
    save('private-smart-print-portrait.png', png(1080, 1920)),
    save('private-smart-print-square.png', png(1000, 1000)),
    save('private-smart-print-four-three.png', png(1200, 900)),
    save('private-smart-print-' + 'long-file-name-'.repeat(8) + '<img onerror=alert(1)>.webp', await picture(900, 1200, 'image/webp')),
  ]
  const corrupt = png(80, 60)
  const broken = save('private-smart-print-corrupt.png', corrupt.subarray(0, corrupt.length - 12))
  // A valid JPEG SOF advertises dimensions, but without scan data it cannot decode.
  const jpeg = readFileSync(files[0])
  let position = 2, frameEnd = 0
  while (position + 4 < jpeg.length) {
    assert.equal(jpeg[position], 255)
    const marker = jpeg[position + 1], length = jpeg.readUInt16BE(position + 2)
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) { frameEnd = position + 2 + length; break }
    position += 2 + length
  }
  assert.ok(frameEnd > 0)
  const badJpeg = save('private-smart-print-undecodable.jpg', Buffer.concat([jpeg.subarray(0, frameEnd), Buffer.from([255, 217])]))
  const exif = Buffer.from([69, 120, 105, 102, 0, 0, 73, 73, 42, 0, 8, 0, 0, 0, 1, 0, 18, 1, 3, 0, 1, 0, 0, 0, 6, 0, 0, 0, 0, 0, 0, 0])
  const exifHeader = Buffer.from([255, 225, 0, exif.length + 2])
  const oriented = save('private-smart-print-exif-6.jpg', Buffer.concat([jpeg.subarray(0, 2), exifHeader, exif, jpeg.subarray(2)]))
  const svg = save('private-smart-print-unsupported.svg', Buffer.from('<svg onload="alert(1)"></svg>'))

  for (const { code } of supportedLocales) {
    const copy = smartPrintCopy[code].ui
    await discovery(code)
    const response = await page.goto(`${origin}/${code}/${slug}`)
    assert.equal(response.status(), 200)
    await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
    await page.getByRole('heading', { name: heading(code), exact: true }).waitFor()
    const prompt = printToolsCopy[code][slug]?.content.drop ?? copy.drop
    await page.locator('.file-picker').getByText(prompt, { exact: true }).waitFor()
    await page.locator('input[type=file]').waitFor({ state: 'attached' })
    assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'index, follow')
    assert.equal(await page.locator('[data-smart-print-draft]').count(), 0)
    assert.equal(await page.locator('.tool-facts').count(), 1)
    assert.equal(await page.getByRole('radio', { name: copy.auto, exact: true }).isChecked(), true)
    await responsive(code, 'initial', code === 'en')
    await page.locator('input[type=file]').setInputFiles(files)
    await waitCount(5); await ready(); await pageCount(1)
    const dimensions = await page.locator('[data-image-dimensions]').allTextContents()
    sizes.forEach(([width, height], index) => assert.equal(dimensions[index], `${width} × ${height} px`))
    const before = await stats()
    assert.ok(before.decodes >= files.length, 'The counter observes the selected source images')
    const mode = async value => page.locator('.smart-print-modes label').filter({ hasText: value === 'auto' ? copy.auto : copy.perPage.replace('{count}', value) }).click()
    await mode(4); await pageCount(2)
    assert.deepEqual(await stats(), before, 'Mode switch does not re-read or re-decode images or rebuild URLs')
    report.cases.push({ locale: code, case: 'five-aspects-auto-to-four-up', autoPages: 1, gridPages: 2, before, after: await stats() })
    await responsive(code, 'loaded', true)
    await editingCases(code)
    for (const [grid, expected] of [[1, 5], [2, 3], [4, 2], [6, 1]]) { await mode(grid); await pageCount(expected) }
    await page.locator('.smart-print-orientation label').filter({ hasText: copy.landscape }).click()
    await mode('auto')
    const expectedLandscape = calculatePrintLayout({ images: sizes.map(([widthPx, heightPx], index) => ({ id: String(index), widthPx, heightPx, rotation: 0 })), paper: 'A4', orientation: 'landscape', mode: 'auto', marginMm: 10, gapMm: 5 }).pages.length
    await pageCount(expectedLandscape)
    await previewMatches({ orientation: 'landscape' })
    const margin = page.locator('.smart-print-measurements input').nth(0), gap = page.locator('.smart-print-measurements input').nth(1)
    await margin.fill('80'); await gap.fill('8')
    const adjusted = calculatePrintLayout({ images: sizes.map(([widthPx, heightPx], index) => ({ id: String(index), widthPx, heightPx, rotation: 0 })), paper: 'A4', orientation: 'landscape', mode: 'auto', marginMm: 80, gapMm: 8 }).pages.length
    await pageCount(adjusted)
    await previewMatches({ orientation: 'landscape', marginMm: 80, gapMm: 8 })
    await margin.fill('105')
    await page.locator('.smart-print-settings').getByText(copy.margin, { exact: true }).waitFor()
    assert.equal(await page.locator('[data-page-count]').count(), 0)
    assert.equal(await count(), 5)
    assert.equal(await page.locator('[data-print-paper]').count(), 0, 'Invalid settings remove stale preview')
    await responsive(code, 'invalid-settings', code === 'en')
    await margin.fill('10'); await gap.fill('5')
    await page.locator('.smart-print-orientation label').filter({ hasText: copy.portrait }).click()
    await mode(4); await gap.fill('190')
    await page.locator('.smart-print-settings').getByText(copy.layout, { exact: true }).waitFor()
    assert.equal(await page.locator('[data-page-count]').count(), 0)
    await gap.fill('5'); await pageCount(2)
    await page.locator('input[type=file]').setInputFiles([files[0], svg, broken, badJpeg])
    await waitCount(6); await ready()
    assert.equal(await page.locator('.smart-print-errors li').count(), 3)
    assert.ok((await page.locator('.smart-print-errors').innerText()).includes(copy.invalid))
    await page.getByRole('button', { name: copy.remove.replace('{name}', files[0].split('/').at(-1)), exact: true }).first().click()
    await waitCount(5); await pageCount(2)
    await previewMatches({ mode: 4 })
    await mode(1)
    await page.getByRole('combobox', { name: copy.choosePage, exact: true }).selectOption('4')
    const removedId = await page.locator('.smart-print-image').last().getAttribute('data-image-id')
    await page.locator('.smart-print-image').last().locator('.smart-print-remove').click()
    await waitCount(4); await pageCount(4)
    await previewMatches({ mode: 1, pageIndex: 3 })
    assert.equal(await page.locator(`[data-preview-image-id="${removedId}"]`).count(), 0, 'Deleting the last page removes stale image and clamps index')
    await page.locator('input[type=file]').setInputFiles([files[0]])
    await waitCount(5); await ready(); await mode(4)
    await previewMatches({ mode: 4, pageIndex: 1 })
    await page.evaluate(() => { window.__smartPrintResources.paused = true })
    await page.locator('input[type=file]').setInputFiles([files[0]])
    await page.locator('.smart-print-reading').waitFor()
    assert.ok((await page.locator('.smart-print-reading').innerText()).includes(copy.reading.split('{done}')[0]))
    await responsive(code, 'reading', code === 'en')
    await page.getByRole('button', { name: copy.clear, exact: true }).click()
    await page.evaluate(() => window.__smartPrintResources.resume())
    await ready(); await waitCount(0)
    assert.equal(await page.locator('[data-print-paper], [data-preview-page], .print-preview-navigation').count(), 0)
    assert.equal(await page.evaluate(() => window.__smartPrintResources.urls.size), 0)
    await page.locator('input[type=file]').setInputFiles([files[0]])
    await waitCount(1); await ready()
    await page.locator('input[type=file]').setInputFiles([files[0]])
    await waitCount(2); await ready()
    const ids = await page.locator('.smart-print-image').evaluateAll(items => items.map(item => item.dataset.imageId))
    assert.equal(new Set(ids).size, 2)
    await page.locator('input[type=file]').setInputFiles(Array.from({ length: 18 }, () => files[1]))
    await waitCount(20); await ready()
    await page.locator('input[type=file]').setInputFiles([files[0]])
    await page.getByText(copy.limit, { exact: true }).waitFor()
    assert.equal(await count(), 20)
    await page.getByRole('button', { name: copy.clear, exact: true }).click()
    await waitCount(0)
    assert.equal(await page.evaluate(() => window.__smartPrintResources.urls.size), 0)
    await page.locator('input[type=file]').setInputFiles([svg])
    await page.locator('.smart-print-errors li').waitFor()
    await ready()
    await page.getByRole('button', { name: copy.clear, exact: true }).click()
    assert.equal(await page.locator('.smart-print-errors li').count(), 0)
    assert.equal(await page.locator('.file-picker').getAttribute('data-state'), 'idle', 'Clear resets the picker error state too')
    await page.locator('input[type=file]').setInputFiles([files[0]])
    await waitCount(1); await ready()
    await page.locator('.tool-page-breadcrumb a').click()
    await page.waitForURL('**/' + code + '/document-tools')
    assert.equal(await page.evaluate(() => window.__smartPrintResources.urls.size), 0, 'SPA unmount releases URLs')
    report.cases.push({ locale: code, case: 'formats-errors-append-remove-clear-capacity-cancel-unmount', status: 'passed' })
    console.log(code + ': upload, settings, resource cleanup and responsive checks passed')
  }

  await page.goto(`${origin}/en/${slug}`)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$nuxt?.isHydrating === false)
  await page.setViewportSize({ width: 320, height: 844 })
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.file-picker button').click()])
  assert.equal(chooser.isMultiple(), true)
  await chooser.setFiles([files[0]])
  await waitCount(1); await ready()
  await page.getByRole('button', { name: smartPrintCopy.en.ui.clear, exact: true }).click()
  await waitCount(0)
  report.cases.push({ case: 'mobile-file-chooser', status: 'passed' })
  await page.setViewportSize({ width: 1440, height: 1000 })
  const bytes = Array.from(readFileSync(files[2]))
  for (const kind of ['drop', 'paste']) {
    await page.locator('.file-picker button').focus()
    await page.locator('.file-picker').evaluate((element, { bytes, kind }) => {
      const data = new DataTransfer(); data.items.add(new File([new Uint8Array(bytes)], 'private-smart-print-' + kind + '.png', { type: 'image/png' }))
      const event = kind === 'drop' ? new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }) : new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })
      element.dispatchEvent(event)
    }, { bytes, kind })
    await waitCount(kind === 'drop' ? 1 : 2); await ready()
  }
  report.cases.push({ case: 'drag-and-paste', status: 'passed' })
  await page.locator('input[type=file]').setInputFiles([oriented])
  await waitCount(3); await ready()
  assert.equal(await page.locator('[data-image-dimensions]').last().innerText(), '1080 × 1920 px')
  await previewMatches()
  const orientedId = await page.locator('.smart-print-image').last().getAttribute('data-image-id')
  await pixelRotation(90, orientedId)
  await page.locator('.smart-print-image').last().locator('.smart-print-rotate').click()
  await previewMatches()
  await pixelRotation(180, orientedId)
  report.cases.push({ case: 'EXIF-normalized-dimensions', status: 'passed' })
  await page.locator('.smart-print-modes label').filter({ hasText: smartPrintCopy.en.ui.perPage.replace('{count}', 2) }).click()
  await page.locator('.smart-print-orientation label').filter({ hasText: smartPrintCopy.en.ui.landscape }).click()
  await page.locator('.smart-print-measurements input').nth(0).fill('12.5')
  await page.locator('.smart-print-measurements input').nth(1).fill('3.25')
  await page.getByRole('combobox', { name: smartPrintCopy.en.ui.choosePage, exact: true }).selectOption('1')
  const languageState = () => page.locator('.smart-print-image').evaluateAll(rows => rows.map(row => ({ id: row.dataset.imageId, rotation: row.dataset.rotation, name: row.querySelector('strong').textContent })))
  const beforeLanguage = await languageState(), languageResources = await stats()
  for (const code of ['ja', 'es', 'zh-cn', 'zh-tw', 'en']) {
    await page.locator('header button[aria-haspopup="menu"][aria-label]').click()
    await page.getByRole('menuitem', { name: supportedLocales.find(locale => locale.code === code).name, exact: true }).click()
    await page.waitForURL(`**/${code}/${slug}`)
    await page.getByRole('heading', { name: heading(code), exact: true }).waitFor()
    assert.deepEqual(await languageState(), beforeLanguage, 'Locale changes retain files, order and rotation')
    assert.deepEqual(await stats(), languageResources, 'Locale changes reuse the existing source resources')
    assert.equal(await page.locator('.smart-print-modes input:checked').inputValue(), '2')
    assert.equal(await page.locator('.smart-print-orientation input:checked').inputValue(), 'landscape')
    assert.deepEqual(await page.locator('.smart-print-measurements input').evaluateAll(inputs => inputs.map(input => input.value)), ['12.5', '3.25'])
    assert.equal(await page.getByRole('combobox', { name: smartPrintCopy[code].ui.choosePage, exact: true }).inputValue(), '1')
    await previewMatches({ mode: 2, orientation: 'landscape', marginMm: 12.5, gapMm: 3.25, pageIndex: 1 })
    report.cases.push({ locale: code, case: 'language-switch-retains-files-settings-and-preview-page', status: 'passed' })
  }
  await page.locator('.tool-page-breadcrumb a').click()
  await page.waitForURL('**/en/document-tools')
  assert.equal(await page.evaluate(() => window.__smartPrintResources.urls.size), 0, 'Leaving the tool still releases every source URL')
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(value => value.includes('private-smart-print'))), false)
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.privateRequests, [])
  assert.deepEqual(report.mutations, [])
  report.status = 'passed'
}
catch (error) {
  report.status = 'failed'; report.failure = error.stack
  await page.screenshot({ path: join(evidence, 'failure.png'), fullPage: true }).catch(() => {})
  throw error
}
finally {
  writeFileSync(join(evidence, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
  console.log(JSON.stringify({ status: report.status, cases: report.cases.length, responsive: report.responsive.length, evidence, failure: report.failure }, null, 2))
}
