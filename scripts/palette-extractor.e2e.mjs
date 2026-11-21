import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { paletteTools, paletteUi } from '../app/i18n/palette.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-palette-evidence')
mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const context = await browser.newContext({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })
const page = await context.newPage()
const report = { browser: browser.version(), passed: [], layouts: [], pageErrors: [], consoleErrors: [], unexpectedRequests: [] }
const swatches = page.locator('.palette-grid .palette-swatch > span:first-child')
const input = () => page.locator('.palette-entry input[type=file], .palette-source input[type=file]')
const controls = page.locator('.palette-settings select')
async function ready() {
  try { await page.locator('.palette-grid').waitFor({ timeout: 12_000 }) }
  catch (cause) { throw new Error(await page.locator('main').innerText(), { cause }) }
}
const bad = { name: 'damaged.png', mimeType: 'image/png', buffer: Buffer.from('damaged') }
const picker = page.locator('.palette-entry .file-picker-well')
context.on('request', (request) => {
  const url = new URL(request.url())
  if (!['http:', 'https:'].includes(url.protocol)) return
  if (url.origin !== origin || !['GET', 'HEAD'].includes(request.method()) || /private-palette-fixture/.test(url.href)) {
    report.unexpectedRequests.push({ url: url.origin + url.pathname, method: request.method() })
  }
})
page.on('response', (response) => {
  if (response.status() >= 400) console.error(response.status(), new URL(response.url()).pathname)
})
page.on('pageerror', cause => report.pageErrors.push(cause.message))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })

async function open(locale = 'en') {
  const path = `/${locale}/image-tools/palette-extractor`
  const response = await page.goto(origin + path)
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  const copy = paletteTools[locale]
  assert.equal(await page.locator('h1').textContent(), copy.content.heading)
  assert.equal(await page.locator('meta[name=description]').getAttribute('content'), copy.seoDescription)
  assert.ok((await page.locator('link[rel=canonical]').getAttribute('href')).endsWith(path))
}

async function image(name, mimeType, width, height, rects) {
  const data = await page.evaluate(({ type, width, height, rects }) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    for (const [color, x, y, w, h] of rects) {
      ctx.fillStyle = color
      ctx.fillRect(x, y, w, h)
    }
    return canvas.toDataURL(type, .92).split(',')[1]
  }, { type: mimeType, width, height, rects })
  return { name, mimeType, buffer: Buffer.from(data, 'base64') }
}

async function drop(file) {
  const transfer = await page.evaluateHandle(({ name, type, data }) => {
    const result = new DataTransfer()
    result.items.add(new File([new Uint8Array(data)], name, { type }))
    return result
  }, { name: file.name, type: file.mimeType, data: [...file.buffer] })
  try { await page.locator('.palette-entry .file-picker').dispatchEvent('drop', { dataTransfer: transfer }) }
  finally { await transfer.dispose() }
}

async function choose(file) {
  await input().setInputFiles(file)
  await ready()
  return await swatches.allTextContents()
}

async function download(format) {
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: `Export ${format}` }).click()
  const saved = await pending
  return { name: saved.suggestedFilename(), data: readFileSync(await saved.path()) }
}

async function layout(locale, width, phase) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${locale} ${width} ${phase} overflow`)
  if (await picker.isVisible()) {
    const bounds = await picker.boundingBox()
    assert.ok(bounds.width <= 961)
    assert.ok(Math.abs(bounds.x - (width - bounds.x - bounds.width)) < 10)
  }
  report.layouts.push({ locale, width, phase })
}

try {
  await open()
  const solid = await image('private-palette-fixture.png', 'image/png', 40, 20, [['#182b49', 0, 0, 40, 20]])
  const two = await image('private-palette-fixture-two.png', 'image/png', 40, 20, [['#ff0000', 0, 0, 30, 20], ['#0000ff', 30, 0, 10, 20]])
  const logo = await image('logo.png', 'image/png', 40, 20, [['#ffffff', 0, 0, 40, 20], ['#0055ff', 0, 0, 10, 20]])
  const white = await image('white.png', 'image/png', 40, 20, [['#fcfcfc', 0, 0, 40, 20]])
  const alpha = await image('transparent.png', 'image/png', 50, 20, [['rgba(255,0,0,.25)', 0, 0, 30, 20], ['#0000ff', 40, 0, 10, 20]])
  const clear = await image('empty.png', 'image/png', 40, 20, [])
  const webp = await image('pattern.webp', 'image/webp', 70, 50, [['#789abc', 0, 0, 70, 50]])
  const strips = Array.from({ length: 30 }, (_, index) => [`hsl(${index * 12} 88% 47%)`, index * 134, 0, 134, 3000])
  const large = await image('large.jpg', 'image/jpeg', 4000, 3000, strips)

  await drop(solid)
  await ready()
  assert.deepEqual(await swatches.allTextContents(), ['#182b49'])
  assert.equal(await controls.nth(0).inputValue(), '6')
  assert.deepEqual(await choose(two), ['#ff0000', '#0000ff'])
  assert.equal(await page.locator('.palette-dominant > span:first-child').textContent(), '#ff0000')
  report.passed.push('Drag upload, exact one- and two-color images, automatic extraction and dominant order')

  await controls.nth(1).selectOption('rgb')
  assert.deepEqual(await swatches.allTextContents(), ['rgb(255, 0, 0)', 'rgb(0, 0, 255)'])
  await page.getByRole('button', { name: 'Copy All' }).click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'rgb(255, 0, 0)\nrgb(0, 0, 255)')
  await page.getByText('Copied to clipboard', { exact: true }).first().waitFor()
  await controls.nth(1).selectOption('hsl')
  assert.deepEqual(await swatches.allTextContents(), ['hsl(0, 100%, 50%)', 'hsl(240, 100%, 50%)'])
  await page.locator('.palette-grid button').last().click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'hsl(240, 100%, 50%)')

  const css = await download('CSS')
  assert.equal(css.name, 'palette-private-palette-fixture-two.css')
  assert.equal(css.data.toString(), ':root {\n  --palette-1: #ff0000;\n  --palette-2: #0000ff;\n}\n')
  const json = await download('JSON')
  const parsed = JSON.parse(json.data.toString())
  assert.equal(parsed.colors.length, 2)
  assert.deepEqual(parsed.dominantColor, { hex: '#ff0000', rgb: { r: 255, g: 0, b: 0 }, hsl: { h: 0, s: 100, l: 50 } })
  const png = await download('PNG')
  assert.equal(png.data.readUInt32BE(0), 0x89504e47)
  assert.equal(png.data.readUInt32BE(16), 1200)
  writeFileSync(join(evidence, 'exported-palette.png'), png.data)
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }))
  await page.getByRole('button', { name: 'Copy All' }).click()
  await page.getByText(paletteUi.en.errors.clipboard, { exact: true }).first().waitFor()
  report.passed.push('HEX/RGB/HSL, single and ordered clipboard copy, Toast failure, CSS/JSON, 1200px PNG download')

  await controls.nth(1).selectOption('hex')
  assert.deepEqual(await choose(logo), ['#ffffff', '#0055ff'])
  const whiteCheckbox = page.getByRole('checkbox', { name: paletteUi.en.ignoreWhite })
  await whiteCheckbox.check()
  await ready()
  assert.deepEqual(await swatches.allTextContents(), ['#0055ff'])
  await input().setInputFiles(white)
  await page.getByText(paletteUi.en.noColorFiltered, { exact: true }).waitFor()
  await whiteCheckbox.uncheck()
  await ready()
  assert.deepEqual(await swatches.allTextContents(), ['#fcfcfc'])
  assert.deepEqual(await choose(alpha), ['#0000ff', '#ff0000'])
  await input().setInputFiles(clear)
  await page.getByText(paletteUi.en.noColor, { exact: true }).waitFor()
  assert.ok((await choose(webp)).length > 0)
  const photo = await choose(process.env.PALETTE_PHOTO ?? 'app/processing/exif-viewer/fixtures/basic.jpg')
  assert.ok(photo.length > 0 && new Set(photo).size === photo.length)
  if (process.env.PALETTE_PHOTO) report.passed.push('Color photograph produces six or fewer unique swatches')
  report.passed.push('White included by default, strict near-white exclusion, transparent image and alpha weighting, WebP and JPEG')

  const initial = await choose(large)
  assert.equal(await page.locator('.palette-file p').textContent(), '4000 × 3000 px')
  assert.ok(initial.length >= 4 && initial.length <= 6)
  for (const count of [4, 8, 12, 6]) {
    await controls.nth(0).selectOption(String(count))
    await ready()
    const colors = await swatches.allTextContents()
    assert.ok(colors.length <= count && new Set(colors).size === colors.length)
    if (count === 6) assert.deepEqual(colors, initial)
  }
  await page.evaluate(({ first, second }) => {
    const input = document.querySelector('.palette-source input[type=file]')
    for (const data of [first, second]) {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(data)], 'race.png', { type: 'image/png' }))
      input.files = transfer.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }, { first: [...two.buffer], second: [...solid.buffer] })
  await ready()
  assert.deepEqual(await swatches.allTextContents(), ['#182b49'])
  await input().setInputFiles(bad)
  await page.getByRole('alert').filter({ hasText: paletteUi.en.errors.invalidImage }).waitFor()
  assert.deepEqual(await choose(solid), ['#182b49'])
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await picker.waitFor()
  await input().setInputFiles({ name: 'unsupported.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') })
  await page.getByRole('alert').filter({ hasText: paletteUi.en.errors.unsupportedFormat }).waitFor()
  const choosing = page.waitForEvent('filechooser')
  await picker.click()
  await (await choosing).setFiles(solid)
  await ready()
  const replacing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Replace image', exact: true }).click()
  await (await replacing).setFiles(two)
  await ready()
  assert.deepEqual(await swatches.allTextContents(), ['#ff0000', '#0000ff'])
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  const oversized = await image('oversized.png', 'image/png', 4100, 4000, [['#fff', 0, 0, 10, 10]])
  await input().setInputFiles(oversized)
  await page.getByRole('alert').filter({ hasText: paletteUi.en.errors.tooLarge }).waitFor()
  report.passed.push('12 MP photo, all count settings, stable distinct colors, stale selection race, damaged and oversize recovery')

  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByRole('button', { name: /Language: English/ }).click()
  await page.getByRole('menuitem', { name: '日本語' }).click()
  await page.waitForURL('**/ja/image-tools/palette-extractor')
  await page.getByRole('heading', { name: paletteTools.ja.content.heading }).waitFor()

  for (const locale of Object.keys(paletteTools)) {
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 990 })
      await open(locale)
      await layout(locale, width, 'initial')
      const captureProcessing = page.evaluate(() => {
        window.paletteProcessingText = ''
        const observer = new MutationObserver(() => {
          const progress = document.querySelector('.palette-inspector[aria-busy=true] .palette-status')
          if (progress) {
            window.paletteProcessingText = progress.textContent
            window.paletteProcessingFits = document.documentElement.scrollWidth <= innerWidth + 1
            observer.disconnect()
          }
        })
        observer.observe(document.querySelector('main'), { childList: true, subtree: true })
      })
      await captureProcessing
      await choose({ ...large, name: 'a'.repeat(100) + '.jpg' })
      assert.deepEqual(await page.evaluate(() => [window.paletteProcessingText, window.paletteProcessingFits]), [paletteUi[locale].extracting, true])
      report.layouts.push({ locale, width, phase: 'processing' })
      await controls.nth(1).selectOption('hsl')
      await layout(locale, width, 'success')
      if (locale === 'en' || width === 320) await page.screenshot({ path: join(evidence, `${locale}-${width}.png`), fullPage: true })
      await input().setInputFiles(bad)
      await page.getByRole('alert').filter({ hasText: paletteUi[locale].errors.invalidImage }).waitFor()
      await layout(locale, width, 'error')
    }
  }
  assert.deepEqual(report.unexpectedRequests, [])
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.consoleErrors, [])
}
finally {
  writeFileSync(join(evidence, 'chrome.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(join(evidence, 'chrome.json'))
  await browser.close()
}
