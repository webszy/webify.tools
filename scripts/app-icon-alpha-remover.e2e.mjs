import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { decode, encode } from 'fast-png'
import { chromium } from 'playwright-core'
import { pngCrc32 } from '~/processing/png/crc'
import { validateRgbPng } from '~/processing/png/validate-rgb'

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const origin = process.argv[2] ?? 'http://localhost:3000'
const dir = process.argv[3] ?? mkdtempSync(join(tmpdir(), 'alpha-png-'))
mkdirSync(dir, { recursive: true })
const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

function joinBytes(...parts) {
  const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    bytes.set(part, offset)
    offset += part.length
  }
  return bytes
}

function chunk(type, data) {
  const bytes = new Uint8Array(12 + data.length)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)], 4)
  bytes.set(data, 8)
  view.setUint32(8 + data.length, pngCrc32(bytes.subarray(4, 8 + data.length)))
  return bytes
}

function ihdr(width, height, bitDepth, colorType) {
  const data = new Uint8Array(13)
  const view = new DataView(data.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  data[8] = bitDepth
  data[9] = colorType
  return chunk('IHDR', data)
}

function save(name, bytes) {
  const path = join(dir, name)
  writeFileSync(path, bytes)
  return path
}

function fill(width, height, pixel) {
  const data = new Uint8Array(width * height * 4)
  for (let index = 0; index < data.length; index += 4) data.set(pixel, index)
  return data
}

const icon = fill(1024, 1024, [0, 0, 0, 0])
for (let y = 400; y < 624; y += 1) {
  for (let x = 400; x < 624; x += 1) {
    const index = (y * 1024 + x) * 4
    icon[index] = 0
    icon[index + 1] = 80
    icon[index + 2] = 255
    icon[index + 3] = 255
  }
}
const gradient = new Uint8Array(8 * 4)
for (let x = 0; x < 8; x += 1) gradient.set([255, 0, 0, x * 32], x * 4)
const wide = fill(40, 20, [255, 128, 0, 255])
for (let index = 0; index < wide.length; index += 4) {
  if ((index / 4) % 40 < 20) wide[index + 3] = 0
}

const files = {
  icon: save('app-icon.png', encode({ width: 1024, height: 1024, data: icon, channels: 4, depth: 8 })),
  opaque: save('opaque.png', encode({ width: 1024, height: 1024, data: fill(1024, 1024, [0, 180, 0, 255]), channels: 4, depth: 8 })),
  rgb: save('rgb.png', encode({ width: 16, height: 16, data: new Uint8Array(16 * 16 * 3).fill(0).map((_, index) => index % 3 === 0 ? 10 : index % 3 === 1 ? 20 : 30), channels: 3, depth: 8 })),
  shadow: save('shadow.png', encode({ width: 8, height: 8, data: fill(8, 8, [0, 0, 0, 128]), channels: 4, depth: 8 })),
  gradient: save('gradient.png', encode({ width: 8, height: 1, data: gradient, channels: 4, depth: 8 })),
  wide: save('wide.png', encode({ width: 40, height: 20, data: wide, channels: 4, depth: 8 })),
  indexed: save('indexed.png', joinBytes(
    signature,
    ihdr(1, 1, 8, 3),
    chunk('PLTE', new Uint8Array([255, 0, 0])),
    chunk('tRNS', new Uint8Array([0])),
    chunk('IDAT', deflateSync(Buffer.from([0, 0]))),
    chunk('IEND', new Uint8Array()),
  )),
  bad: save('bad.png', Buffer.from('not a png')),
  huge: save('huge.png', joinBytes(signature, ihdr(9000, 10, 8, 2), chunk('IDAT', new Uint8Array([1, 2, 3])), chunk('IEND', new Uint8Array()))),
  big: save('big.png', Buffer.alloc(10 * 1024 * 1024 + 1)),
  animated: save('animated.png', joinBytes(
    signature,
    ihdr(1, 1, 8, 2),
    chunk('acTL', new Uint8Array(8)),
    chunk('IDAT', new Uint8Array([1, 2, 3])),
    chunk('IEND', new Uint8Array()),
  )),
}

function near(actual, expected) {
  assert.equal(actual.length, expected.length)
  for (let index = 0; index < actual.length; index += 1) {
    assert.ok(Math.abs(actual[index] - expected[index]) <= 1, `${actual.join(',')} vs ${expected.join(',')}`)
  }
}

function rgbAt(bytes, x, y) {
  const image = decode(bytes)
  const index = (y * image.width + x) * image.channels
  return {
    width: image.width,
    height: image.height,
    channels: image.channels,
    rgb: [image.data[index], image.data[index + 1], image.data[index + 2]],
  }
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  await page.waitForLoadState('networkidle')
}

async function waitReady(page) {
  try {
    await page.waitForFunction(() => document.querySelector('.alpha-tool')?.dataset.phase === 'ready', undefined, { timeout: 30000 })
  }
  catch (error) {
    const details = await page.evaluate(() => ({
      phase: document.querySelector('.alpha-tool')?.dataset.phase ?? null,
      href: location.href,
      text: document.body.innerText.slice(0, 700),
    })).catch(cause => String(cause))
    throw new Error(`${error.message} ${JSON.stringify(details)}`, { cause: error })
  }
}

async function pickBackground(page, name) {
  await page.getByRole('radio', { name }).check({ force: true })
  await page.waitForFunction(() => document.querySelector('.alpha-tool')?.dataset.phase !== 'ready', undefined, { timeout: 5000 })
  await waitReady(page)
}

async function choose(page, path, replace) {
  const selector = replace ? '.alpha-replace-input' : '.alpha-entry input[type="file"]'
  await page.locator(selector).setInputFiles(path)
}

async function downloadPng(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.alpha-button-primary').click(),
  ])
  const path = join(dir, `out-${Date.now()}-${download.suggestedFilename()}`)
  await download.saveAs(path)
  return { name: download.suggestedFilename(), bytes: new Uint8Array(readFileSync(path)) }
}

async function previewPixel(page, x, y) {
  return page.evaluate(({ x, y }) => {
    const image = document.querySelectorAll('.alpha-pane')[1]?.querySelector('img')
    if (!image?.naturalWidth) return null
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0)
    const pixel = context.getImageData(x, y, 1, 1).data
    return { width: image.naturalWidth, height: image.naturalHeight, rgb: [pixel[0], pixel[1], pixel[2]], alpha: pixel[3] }
  }, { x, y })
}

const browser = await chromium.launch({ executablePath: chrome, headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('pageerror', error => console.log('PAGEERROR', error.message))
await page.addInitScript(() => {
  const live = new Set()
  const create = URL.createObjectURL
  const revoke = URL.revokeObjectURL
  URL.createObjectURL = function (object) {
    const url = create.call(URL, object)
    live.add(url)
    return url
  }
  URL.revokeObjectURL = function (url) {
    live.delete(url)
    return revoke.call(URL, url)
  }
  globalThis.__pngUrls = live
})

try {
  await open(page, `${origin}/en/image-tools/app-icon-alpha-remover`)
  await page.getByRole('heading', { level: 1, name: 'App Icon Alpha Remover' }).waitFor()
  assert.match(await page.locator('h1 + p').innerText(), /Remove alpha channels from PNG app icons/)
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'index, follow')
  assert.ok(await page.locator('.tool-facts').count())
  await page.screenshot({ path: join(dir, '01-entry.png'), fullPage: true })

  await choose(page, files.bad, false)
  await page.getByText('Invalid PNG file.').waitFor()
  assert.equal(await page.locator('.alpha-tool').getAttribute('data-phase'), 'error')
  await page.screenshot({ path: join(dir, '02-invalid.png'), fullPage: true })

  await choose(page, files.huge, false)
  await page.getByText('This PNG is too large.').waitFor()
  await choose(page, files.big, false)
  await page.getByText('This PNG is too large.').waitFor()
  await choose(page, files.animated, false)
  await page.getByText('Unsupported animated PNG.').waitFor()
  assert.equal(await page.locator('.alpha-workspace').count(), 0)

  await choose(page, files.indexed, false)
  await waitReady(page)
  assert.equal(await page.locator('.alpha-state').getAttribute('data-status'), 'transparency')
  assert.equal(await page.locator('.alpha-state').getAttribute('data-color-type'), '3')
  assert.equal(await page.locator('.alpha-state').getAttribute('data-transparent'), 'true')
  await page.getByText('Transparency information detected').waitFor()
  let downloaded = await downloadPng(page)
  assert.equal(downloaded.name, 'indexed-no-alpha.png')
  let validation = validateRgbPng(downloaded.bytes, { width: 1, height: 1 })
  assert.equal(validation.valid, true)
  assert.equal(validation.colorType, 2)
  assert.equal(validation.bitDepth, 8)
  assert.equal(validation.hasTransparency, false)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [255, 255, 255])

  await choose(page, files.bad, true)
  await page.getByText('Invalid PNG file.').waitFor()
  assert.equal(await page.locator('.alpha-filename').innerText(), 'indexed.png')
  assert.equal(await page.locator('.alpha-tool').getAttribute('data-phase'), 'ready')
  await page.locator('.alpha-replace-input').evaluate((input) => {
    input.value = ''
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  assert.equal(await page.locator('.alpha-filename').innerText(), 'indexed.png')

  await choose(page, files.rgb, true)
  await waitReady(page)
  assert.equal(await page.locator('.alpha-state').getAttribute('data-status'), 'absent')
  assert.equal(await page.locator('.alpha-state').getAttribute('data-transparent'), 'false')
  await page.getByText('No alpha channel', { exact: true }).waitFor()
  await page.getByText('PNG · RGB · 8-bit · No Alpha', { exact: true }).waitFor()
  downloaded = await downloadPng(page)
  validation = validateRgbPng(downloaded.bytes, { width: 16, height: 16 })
  assert.equal(validation.valid, true)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [10, 20, 30])

  await choose(page, files.wide, true)
  await waitReady(page)
  await page.getByText('App icons are typically square.').waitFor()
  await page.getByText('40 × 20 px').first().waitFor()
  downloaded = await downloadPng(page)
  validation = validateRgbPng(downloaded.bytes, { width: 40, height: 20 })
  assert.equal(validation.valid, true)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [255, 255, 255])
  near(rgbAt(downloaded.bytes, 30, 0).rgb, [255, 128, 0])

  await choose(page, files.shadow, true)
  await waitReady(page)
  downloaded = await downloadPng(page)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [127, 127, 127])
  await page.getByRole('radio', { name: 'Custom Color' }).check({ force: true })
  await page.locator('.alpha-hex input').fill('#FF0000')
  await page.locator('.alpha-hex input').blur()
  await page.waitForFunction(() => document.querySelector('.alpha-tool')?.dataset.phase !== 'ready')
  await waitReady(page)
  assert.equal(await page.locator('.alpha-button-primary').isDisabled(), false)
  downloaded = await downloadPng(page)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [127, 0, 0])
  const shown = await previewPixel(page, 0, 0)
  near(shown.rgb, [127, 0, 0])
  assert.equal(shown.alpha, 255)
  assert.equal(shown.width, 8)
  assert.equal(shown.height, 8)
  await page.screenshot({ path: join(dir, '03-custom-background.png'), fullPage: true })

  await pickBackground(page, 'White')
  await choose(page, files.gradient, true)
  await waitReady(page)
  downloaded = await downloadPng(page)
  validation = validateRgbPng(downloaded.bytes, { width: 8, height: 1 })
  assert.equal(validation.valid, true)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [255, 255, 255])
  near(rgbAt(downloaded.bytes, 4, 0).rgb, [255, 127, 127])
  near(rgbAt(downloaded.bytes, 7, 0).rgb, [255, 31, 31])

  await choose(page, files.opaque, true)
  await waitReady(page)
  assert.equal(await page.locator('.alpha-state').getAttribute('data-status'), 'detected')
  assert.equal(await page.locator('.alpha-state').getAttribute('data-color-type'), '6')
  assert.equal(await page.locator('.alpha-state').getAttribute('data-transparent'), 'false')
  await page.getByText('Alpha detected', { exact: true }).waitFor()
  downloaded = await downloadPng(page)
  validation = validateRgbPng(downloaded.bytes, { width: 1024, height: 1024 })
  assert.equal(validation.valid, true)
  near(rgbAt(downloaded.bytes, 10, 10).rgb, [0, 180, 0])

  await choose(page, files.icon, true)
  await waitReady(page)
  assert.equal(await page.locator('.alpha-state').getAttribute('data-transparent'), 'true')
  downloaded = await downloadPng(page)
  assert.equal(downloaded.name, 'app-icon-no-alpha.png')
  validation = validateRgbPng(downloaded.bytes, { width: 1024, height: 1024 })
  assert.equal(validation.valid, true)
  assert.equal(validation.hasTransparency, false)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [255, 255, 255])
  near(rgbAt(downloaded.bytes, 500, 500).rgb, [0, 80, 255])
  await page.screenshot({ path: join(dir, '04-icon-white.png'), fullPage: true })
  await pickBackground(page, 'Black')
  downloaded = await downloadPng(page)
  near(rgbAt(downloaded.bytes, 0, 0).rgb, [0, 0, 0])
  near(rgbAt(downloaded.bytes, 500, 500).rgb, [0, 80, 255])
  const iconPreview = await previewPixel(page, 0, 0)
  near(iconPreview.rgb, [0, 0, 0])
  assert.equal(iconPreview.width, 1024)
  await page.screenshot({ path: join(dir, '05-icon-black.png'), fullPage: true })

  await page.waitForTimeout(1700)
  assert.equal(await page.evaluate(() => globalThis.__pngUrls.size), 2)
  await page.evaluate(() => { globalThis.__pngMarker = 1 })
  await page.locator('.alpha-breadcrumb a').click()
  await page.waitForFunction(() => location.pathname.endsWith('/image-tools'))
  assert.equal(await page.evaluate(() => globalThis.__pngMarker), 1)
  assert.equal(await page.evaluate(() => globalThis.__pngUrls.size), 0)

  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, `${origin}/en/image-tools/app-icon-alpha-remover`)
  await choose(page, files.wide, false)
  await waitReady(page)
  const mobile = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    columns: getComputedStyle(document.querySelector('.alpha-compare')).gridTemplateColumns,
    button: document.querySelector('.alpha-button-primary').getBoundingClientRect().height,
  }))
  assert.equal(mobile.overflow, false)
  assert.equal(mobile.columns.includes(' '), false)
  assert.ok(mobile.button >= 44)
  await page.screenshot({ path: join(dir, '06-mobile.png'), fullPage: true })

  await page.setViewportSize({ width: 1280, height: 720 })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const dock = await page.evaluate(() => {
    const button = document.querySelector('.alpha-button-primary').getBoundingClientRect()
    const bar = document.querySelector('.dockbar').getBoundingClientRect()
    const covered = button.bottom > bar.top + 1 && button.top < bar.bottom && button.bottom > 0 && button.top < window.innerHeight
    return { covered, buttonBottom: button.bottom, dockTop: bar.top }
  })
  assert.equal(dock.covered, false, JSON.stringify(dock))

  await page.setViewportSize({ width: 1440, height: 900 })
  const desktopColumns = await page.locator('.alpha-compare').evaluate(element => getComputedStyle(element).gridTemplateColumns)
  assert.ok(desktopColumns.includes(' '))

  const responsive = []
  for (const width of [320, 375, 768, 959, 960, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 640 ? 812 : 900 })
    const state = await page.evaluate(() => ({
      width: innerWidth,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      columns: getComputedStyle(document.querySelector('.alpha-compare')).gridTemplateColumns,
    }))
    assert.equal(state.overflow, false, `Page overflow at ${width}px`)
    responsive.push(state)
    if (width === 960) await page.screenshot({ path: join(dir, '07-tablet.png'), fullPage: true })
  }
  save('responsive.json', JSON.stringify(responsive, null, 2))

  const locales = [
    ['zh-cn', '去除应用图标透明通道', 'RGB PNG 已验证。'],
    ['zh-tw', '移除 App 圖示透明通道', 'RGB PNG 已驗證。'],
    ['ja', 'アプリアイコンのアルファを削除', 'RGB PNG を検証しました。'],
    ['es', 'Quitar alfa de iconos de app', 'PNG RGB verificado.'],
  ]
  for (const [code, heading, verified] of locales) {
    await open(page, `${origin}/${code}/image-tools/app-icon-alpha-remover`)
    await page.getByRole('heading', { level: 1, name: heading }).waitFor()
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'index, follow')
    assert.ok(await page.locator('.tool-facts').count())
    await choose(page, files.rgb, false)
    await page.getByText(verified, { exact: true }).waitFor({ timeout: 20000 })
    assert.equal(await page.locator('.alpha-tool').getAttribute('data-phase'), 'ready')
    if (code === 'es') await page.screenshot({ path: join(dir, '08-es.png'), fullPage: true })
  }
  save('results.json', JSON.stringify({ status: 'passed', responsiveCases: responsive.length, languages: 5, downloadedFilesChecked: true, pixelsChecked: true, objectUrlsCleanedOnUnmount: true }, null, 2))
}
catch (cause) {
  await page.screenshot({ path: join(dir, 'failure.png'), fullPage: true }).catch(() => {})
  save('results.json', JSON.stringify({ status: 'failed', error: String(cause) }, null, 2))
  throw cause
}
finally {
  await browser.close()
}

console.log('App Icon Alpha Remover end-to-end checks passed in Chrome.')
