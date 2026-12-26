import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { decode, encode } from 'fast-png'
import { unzipSync } from 'fflate'
import { JSDOM } from 'jsdom'
import { chromium, firefox, webkit } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { faviconCopy } from '../app/i18n/favicon-generator.ts'
import { iconSizes } from '../app/processing/favicon/model.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-favicon-evidence')
const engine = process.env.FAVICON_BROWSER ?? 'chrome'
const browsers = {
  chrome: [chromium, { channel: 'chrome' }],
  edge: [chromium, { channel: 'msedge' }],
  firefox: [firefox, {}],
  webkit: [webkit, {}],
}
assert.ok(Object.hasOwn(browsers, engine), `Unknown browser ${engine}`)
await mkdir(evidence, { recursive: true })
const [launcher, launchOptions] = browsers[engine]
const browser = await launcher.launch({
  ...(process.env.FAVICON_BROWSER_PATH ? { executablePath: process.env.FAVICON_BROWSER_PATH } : launchOptions),
  headless: process.env.FAVICON_HEADED !== '1',
  timeout: 45_000,
})
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
const report = { engine, version: browser.version(), origin, cases: [], layouts: [], storySsr: [], storyLayouts: [], requests: [], unexpected: [], errors: [] }
const internalRequest = url => url.origin === origin
const permittedPageView = url => ['www.googletagmanager.com', 'www.google-analytics.com'].includes(url.hostname)
await context.route('**/*', (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
  const record = `${request.method()} ${url.pathname}${url.search}`
  if (internalRequest(url) && ['GET', 'HEAD'].includes(request.method())) {
    report.requests.push(record)
    return route.continue()
  }
  if (!permittedPageView(url)) report.unexpected.push(`${request.method()} ${url.href}`)
  return route.fulfill({ status: 204 })
})

const page = await context.newPage()
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error' || /hydration.*mismatch|\[i18n\] missing/i.test(message.text())) report.errors.push(message.text())
})
const english = faviconCopy.en.ui
const uploadInput = page.locator('.favicon-entry input[type="file"]')
const status = page.locator('[data-favicon-status]')
const filename = page.locator('[data-favicon-filename]')
const meta = page.locator('[data-favicon-source-meta]')
const fixtureName = `Logo “?><& カフェ”.png`
const longName = `Webify-${'a'.repeat(150)}-圖示.png`

function makePng(width, height, transparent = false) {
  const data = new Uint8Array(width * height * 4)
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const inside = Math.hypot(column / width - 0.5, row / height - 0.5) <= 0.44
      const mark = Math.abs(column / width - 0.5) < 0.15 && Math.abs(row / height - 0.5) < 0.17
      const offset = (row * width + column) * 4
      data.set(mark ? [235, 193, 71, 255] : [40, 76, 190, !transparent || inside ? 255 : 0], offset)
    }
  }
  return Buffer.from(encode({ width, height, data, channels: 4 }))
}

const files = {
  square: { name: fixtureName, mimeType: 'image/png', buffer: makePng(512, 512) },
  wide: { name: longName, mimeType: 'image/png', buffer: makePng(800, 512) },
  transparent: { name: 'transparent.png', mimeType: 'image/png', buffer: makePng(1024, 1024, true) },
  small: { name: 'low-resolution.png', mimeType: 'image/png', buffer: makePng(24, 18) },
  broken: { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not a PNG') },
  unsupported: { name: 'unsupported.txt', mimeType: 'text/plain', buffer: Buffer.from('text') },
  vector: {
    name: 'vector.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="20 10 100 60">
      <style>.mark{fill:#2850bc}</style><rect class="mark" x="20" y="10" width="100" height="60"/>
      <circle cx="70" cy="40" r="12" fill="#ebc147"/></svg>`),
  },
  activeSvg: {
    name: 'static-profile-test.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from(`<?xml-stylesheet href="https://favicon-fixture.invalid/sheet.css"?>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="void 0">
        <style>@import "https://favicon-fixture.invalid/style.css";.logo{fill:#2850bc;animation-name:example}</style>
        <script>/* marker */</script><foreignObject width="5" height="5"/>
        <image href="https://favicon-fixture.invalid/image.png" width="20" height="20"/>
        <rect class="logo" width="100" height="100"><animate attributeName="opacity" values="0;1" dur="1s"/></rect>
      </svg>`),
  },
  dtd: { name: 'dtd.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<!DOCTYPE svg []><svg xmlns="http://www.w3.org/2000/svg"/>') },
}

async function waitForHydration() {
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}

async function open(code = 'en') {
  const response = await page.goto(`${origin}/${code}/favicon-generator`)
  assert.equal(response.status(), 200)
  await waitForHydration()
  assert.equal(await page.locator('h1').textContent(), faviconCopy[code].tool.content.heading)
  return response
}

function checkStorySsr(html, code, title) {
  const dom = new JSDOM(html)
  try {
    const { document, Node } = dom.window
    assert.equal(document.querySelectorAll('main .tool-story').length, 1)
    const story = document.querySelector('main .tool-story')
    const heading = story.querySelector('h2')
    assert.equal(heading.textContent, title)
    assert.equal(document.getElementById(story.getAttribute('aria-labelledby')), heading)
    assert.equal(story.querySelector('.tool-story-brand').textContent.trim(), 'ONE TOOL, ONE STORY')
    const text = [...story.querySelectorAll('.tool-story-body p')].map(p => p.textContent)
    assert.deepEqual(text, faviconCopy[code].tool.story.paragraphs)
    assert.equal(story.querySelector('footer'), null)
    assert.ok(document.querySelector('.favicon-entry').compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING)
    assert.ok(story.compareDocumentPosition(document.querySelector('.favicon-guide h2')) & Node.DOCUMENT_POSITION_FOLLOWING)
    report.storySsr.push({ code, title, paragraphs: text.length })
  }
  finally { dom.window.close() }
}

async function checkStoryLayout(code, width) {
  const story = page.locator('main .tool-story')
  const colors = []
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    const layout = await story.evaluate((section) => {
      const readable = [...section.querySelectorAll('.tool-story-brand, h2, p')].every((part) => {
        part.scrollIntoView({ block: 'center', behavior: 'instant' })
        const { left, right, top, bottom } = part.getBoundingClientRect()
        return left >= 0 && right <= innerWidth + 1 && part.scrollWidth <= part.clientWidth + 1
          && part.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
      })
      return { readable, background: getComputedStyle(section).backgroundColor, text: getComputedStyle(section.querySelector('p')).color }
    })
    assert.ok(layout.readable, `${code}/${width}/${colorScheme} story text is readable`)
    colors.push(layout)
    report.storyLayouts.push({ code, width, colorScheme, ...layout })
    if ((code === 'en' && width === 1440) || (code === 'zh-cn' && width === 320)) {
      const clip = await story.evaluate((section) => {
        const { left, top, width, height } = section.getBoundingClientRect()
        return { x: left + scrollX, y: top + scrollY, width, height }
      })
      await page.screenshot({
        path: join(evidence, `story-${code}-${width}-${colorScheme}.png`), fullPage: true, clip, animations: 'disabled',
        style: '.tools-layout > header, .dockbar, #nuxt-devtools-container { visibility: hidden !important; }',
      })
    }
  }
  assert.notEqual(colors[0].background, colors[1].background)
  assert.notEqual(colors[0].text, colors[1].text)
  await page.emulateMedia({ colorScheme: 'light' })
}

async function untilText(locator, text) {
  await locator.and(page.getByText(text, { exact: true })).waitFor()
}

async function choose(file, copy = english) {
  const picker = await filename.isVisible()
    ? page.locator('.tool-page-file-action')
    : page.locator('.favicon-entry button')
  const [dialog] = await Promise.all([page.waitForEvent('filechooser'), picker.click()])
  await dialog.setFiles(file)
  await untilText(filename, file.name)
  await untilText(status, copy.ready)
  await page.waitForFunction(() => [...document.querySelectorAll('[data-favicon-preview]')].every(image => image.complete && image.naturalWidth))
}

async function download(label, name) {
  const [result] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: label, exact: true }).click()])
  assert.equal(await result.failure(), null)
  assert.equal(result.suggestedFilename(), name)
  return readFile(await result.path())
}

function pixel(image, column, row) {
  const start = (row * image.width + column) * image.channels
  const [red, green, blue, alpha = 255] = image.data.subarray(start, start + image.channels)
  return [red, green, blue, alpha]
}

function bounds(image, isArtwork) {
  const box = { left: image.width, right: -1, top: image.height, bottom: -1 }
  for (let row = 0; row < image.height; row++) {
    for (let column = 0; column < image.width; column++) {
      if (!isArtwork(pixel(image, column, row))) continue
      box.left = Math.min(box.left, column)
      box.right = Math.max(box.right, column)
      box.top = Math.min(box.top, row)
      box.bottom = Math.max(box.bottom, row)
    }
  }
  assert.ok(box.right >= box.left && box.bottom >= box.top, 'Visible artwork')
  return { ...box, width: box.right - box.left + 1, height: box.bottom - box.top + 1 }
}

function checkIco(bytes, contents) {
  bytes = Buffer.from(bytes)
  assert.deepEqual([...bytes.subarray(0, 6)], [0, 0, 1, 0, 3, 0])
  let expectedOffset = 54
  for (const [index, size] of [16, 32, 48].entries()) {
    const entry = 6 + 16 * index
    assert.deepEqual([...bytes.subarray(entry, entry + 2)], [size, size])
    assert.equal(bytes.readUInt16LE(entry + 4), 1)
    assert.equal(bytes.readUInt16LE(entry + 6), 32)
    const length = bytes.readUInt32LE(entry + 8)
    const offset = bytes.readUInt32LE(entry + 12)
    assert.equal(offset, expectedOffset)
    const frame = bytes.subarray(offset, offset + length)
    const image = decode(frame)
    assert.deepEqual([image.width, image.height, image.channels], [size, size, 4])
    if (size < 48) assert.deepEqual(frame, Buffer.from(contents[`favicon-${size}x${size}.png`]))
    expectedOffset += length
  }
  assert.equal(expectedOffset, bytes.length)
}

function checkPackage(data, hasSvg = false) {
  const contents = unzipSync(data)
  const expected = [...Object.keys(iconSizes), 'favicon.ico', 'favicon.html', 'site.webmanifest', ...(hasSvg ? ['favicon.svg'] : [])]
  assert.deepEqual(Object.keys(contents).sort(), expected.sort())
  for (const [name, size] of Object.entries(iconSizes)) {
    const image = decode(contents[name])
    assert.deepEqual([image.width, image.height, image.depth], [size, size, 8], name)
  }
  checkIco(contents['favicon.ico'], contents)
  const manifest = JSON.parse(Buffer.from(contents['site.webmanifest']).toString('utf8'))
  assert.equal(manifest.scope, undefined)
  assert.equal(manifest.start_url, undefined)
  assert.equal(manifest.icons.length, 3)
  for (const icon of manifest.icons) {
    assert.equal(icon.sizes, `${iconSizes[icon.src]}x${iconSizes[icon.src]}`)
    assert.equal(icon.type, 'image/png')
    assert.equal(icon.purpose, icon.src.includes('maskable') ? 'maskable' : 'any')
    assert.ok(contents[icon.src])
  }
  const html = Buffer.from(contents['favicon.html']).toString('utf8')
  assert.equal(html.includes('favicon.svg'), hasSvg)
  for (const match of html.matchAll(/href="\/([^"]+)"/g)) assert.ok(contents[match[1]], match[1])
  for (const name of ['apple-touch-icon.png', 'android-chrome-maskable-512x512.png']) {
    const image = decode(contents[name])
    if (image.channels === 4) assert.ok(image.data.every((value, index) => index % 4 !== 3 || value === 255), name)
  }
  return { contents, manifest, html }
}

async function caseRun(name, work) {
  await work()
  report.cases.push(name)
  console.log(`PASS ${name}`)
}

async function assertViewport(code, width, region) {
  const problem = await page.evaluate(() => {
    if (document.documentElement.scrollWidth <= innerWidth) return null
    const offenders = [...document.querySelectorAll('body *')].filter(element => element.getBoundingClientRect().right > innerWidth + 1)
    return {
      viewport: innerWidth,
      page: document.documentElement.scrollWidth,
      elements: offenders.slice(0, 12).map(element => [element.tagName, element.getAttribute('class'), element.getBoundingClientRect().right]),
    }
  })
  if (problem) await page.screenshot({ path: join(evidence, `${code}-${width}-${region}-overflow.png`) })
  assert.equal(problem, null, `${code} ${width} ${region} overflow ${JSON.stringify(problem)}`)
}

try {
  await open()
  await caseRun('file chooser, special filename, PNG/ICO/ZIP/HTML and exact preview bytes', async () => {
    await choose(files.square)
    assert.match(await meta.textContent(), /512 × 512/)
    assert.match(await meta.textContent(), /No transparency detected/)
    const name = 'Site "A" <&> 東京'
    const shortName = 'Logo “🚀” \\'
    await page.getByLabel(english.websiteName, { exact: true }).fill(name)
    await page.getByLabel(english.shortName, { exact: true }).fill(shortName)
    await page.getByLabel(english.themeColor, { exact: true }).fill('#2142ab')
    await page.getByLabel(english.manifestBackground, { exact: true }).fill('#ede8ff')
    const zip = await download(english.downloadZip, 'favicon-package.zip')
    const { contents, manifest, html } = checkPackage(zip)
    assert.deepEqual([manifest.name, manifest.short_name, manifest.theme_color, manifest.background_color], [name, shortName, '#2142ab', '#ede8ff'])
    assert.deepEqual(await download(english.downloadIco, 'favicon.ico'), Buffer.from(contents['favicon.ico']))
    assert.equal((await download(english.downloadHtml, 'favicon.html')).toString(), html)
    const previews = await page.locator('[data-favicon-preview]').evaluateAll(images => Promise.all(images.map(async (image) => {
      const bytes = new Uint8Array(await (await fetch(image.src)).arrayBuffer())
      return [image.dataset.faviconPreview, [...bytes]]
    })))
    for (const [key, bytes] of previews) assert.deepEqual(Buffer.from(bytes), Buffer.from(contents[key]), key)
    assert.equal(pixel(decode(contents['favicon-32x32.png']), 0, 0)[3], 0)
    assert.deepEqual(pixel(decode(contents['apple-touch-icon.png']), 0, 0), [255, 255, 255, 255])
    const maskable = decode(contents['android-chrome-maskable-512x512.png'])
    for (let row = 0; row < 512; row++) {
      for (let column = 0; column < 512; column++) {
        if (Math.hypot(row + 0.5 - 256, column + 0.5 - 256) > 512 * 0.4) {
          assert.deepEqual(pixel(maskable, column, row), [255, 255, 255, 255])
        }
      }
    }
    assert.notDeepEqual(contents['android-chrome-512x512.png'], contents['android-chrome-maskable-512x512.png'])
    await writeFile(join(evidence, 'favicon-package.zip'), zip)
    await writeFile(join(evidence, 'favicon.ico'), contents['favicon.ico'])
    if (engine === 'chrome' || engine === 'edge') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await page.getByRole('button', { name: english.copyHtml, exact: true }).click()
      await page.getByText(english.copiedHtml, { exact: true }).waitFor()
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), html)
      await page.getByRole('button', { name: english.copyManifest, exact: true }).click()
      await page.getByText(english.copiedManifest, { exact: true }).waitFor()
      assert.deepEqual(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())), manifest)
    }
  })

  await caseRun('SVG sanitization, vector export, viewBox and external resource isolation', async () => {
    for (const file of [files.vector, files.activeSvg]) {
      await choose(file)
      const { contents } = checkPackage(await download(english.downloadZip, 'favicon-package.zip'), true)
      const dom = new JSDOM(Buffer.from(contents['favicon.svg']).toString(), { contentType: 'image/svg+xml' })
      try {
        const svg = dom.window.document
        assert.equal(svg.documentElement.getAttribute('viewBox'), '0 0 512 512')
        assert.ok(svg.querySelector('rect'))
        assert.doesNotMatch(svg.documentElement.outerHTML, /favicon-fixture\.invalid|onload=|<script|foreignObject|<image|<animate|animation-name/i)
        assert.ok(svg.querySelector('style')?.textContent.includes('fill:#2850bc'))
        if (file === files.vector) assert.ok(svg.querySelector('[viewBox="20 10 100 60"]'))
      }
      finally { dom.window.close() }
      const vectorCenter = await page.evaluate(async (bytes) => {
        const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/svg+xml' }))
        const image = new Image()
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 512
        try {
          image.src = url
          await image.decode()
          const drawing = canvas.getContext('2d')
          drawing.drawImage(image, 0, 0, 512, 512)
          return [...drawing.getImageData(256, 256, 1, 1).data]
        }
        finally { URL.revokeObjectURL(url) }
      }, [...contents['favicon.svg']])
      assert.deepEqual(vectorCenter, pixel(decode(contents['android-chrome-512x512.png']), 256, 256))
    }
    await uploadInput.setInputFiles(files.dtd)
    await page.getByText(english.errors.svg, { exact: true }).waitFor()
    await untilText(filename, files.activeSvg.name)
    await choose(files.vector)
  })

  if (engine === 'chrome') {
    await caseRun('transparent and low-resolution PNG, non-square contain and cover, solid color and mask preview', async () => {
      await choose(files.transparent)
      assert.match(await meta.textContent(), /1024 × 1024.+Transparency detected/)
      await choose(files.small)
      await page.getByText(english.smallImage, { exact: true }).waitFor()
      await choose(files.wide)
      const initial = checkPackage(await download(english.downloadZip, 'favicon-package.zip')).contents
      const visible = values => values[3] >= 128
      const contained = bounds(decode(initial['android-chrome-192x192.png']), visible)
      assert.ok(Math.abs(contained.width / contained.height - 800 / 512) < 0.05)
      await page.getByText(english.cover, { exact: true }).click()
      await page.locator('#favicon-padding').press('End')
      await untilText(status, english.ready)
      const padded = checkPackage(await download(english.downloadZip, 'favicon-package.zip')).contents
      const covered = bounds(decode(padded['android-chrome-192x192.png']), visible)
      assert.equal(covered.width, covered.height)
      assert.ok(covered.width > 70 && covered.width < 80)
      const apple = bounds(decode(padded['apple-touch-icon.png']), ([red, green, blue]) => Math.min(red, green, blue) < 200)
      assert.ok(Math.abs(apple.width / apple.height - 800 / 512) < 0.08)
      await page.getByText(english.solid, { exact: true }).click()
      await page.getByLabel(english.backgroundColor).fill('#335577')
      await untilText(status, english.ready)
      const solid = checkPackage(await download(english.downloadZip, 'favicon-package.zip')).contents
      for (const png of [solid['favicon-16x16.png'], solid['apple-touch-icon.png'], solid['android-chrome-maskable-512x512.png']]) {
        assert.deepEqual(pixel(decode(png), 0, 0), [51, 85, 119, 255])
      }
      await page.getByLabel(english.simulateMask).check()
      assert.ok(await page.locator('.favicon-mask-rounded').isVisible())
      await page.getByRole('button', { name: english.zoom }).click()
      await page.getByRole('dialog').waitFor()
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
    })

    await caseRun('JPEG orientation and static WebP', async () => {
      const bytes = await page.evaluate(async () => {
        const canvas = document.createElement('canvas')
        canvas.width = 80
        canvas.height = 40
        const ctx = canvas.getContext('2d')
        ctx.fillStyle = '#2850bc'
        ctx.fillRect(0, 0, 80, 40)
        return Promise.all(['image/jpeg', 'image/webp'].map(async type =>
          [...new Uint8Array(await (await new Promise(resolve => canvas.toBlob(resolve, type))).arrayBuffer())]))
      })
      const jpeg = Buffer.from(bytes[0])
      const orientation = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
      await choose({ name: 'oriented.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([jpeg.subarray(0, 2), orientation, jpeg.subarray(2)]) })
      assert.match(await meta.textContent(), /40 × 80/)
      await choose({ name: 'image.webp', mimeType: 'image/webp', buffer: Buffer.from(bytes[1]) })
      assert.match(await meta.textContent(), /80 × 40/)
    })

    await caseRun('invalid replacement, same-file reselection, cancel, latest selection wins, reset and drop', async () => {
      await uploadInput.setInputFiles(files.broken)
      await page.getByText(english.errors.invalid, { exact: true }).waitFor()
      await untilText(filename, 'image.webp')
      await uploadInput.setInputFiles(files.unsupported)
      await page.getByText(english.errors.invalid, { exact: true }).waitFor()
      await uploadInput.setInputFiles({ name: 'oversize.png', mimeType: 'image/png', buffer: makePng(8193, 1) })
      await page.getByText(english.errors.dimensions, { exact: true }).waitFor()
      await choose(files.wide)
      const previous = await page.locator('[data-favicon-preview]').first().getAttribute('src')
      await choose(files.wide)
      assert.notEqual(await page.locator('[data-favicon-preview]').first().getAttribute('src'), previous)
      await page.evaluate(() => {
        const original = Blob.prototype.arrayBuffer
        Blob.prototype.arrayBuffer = async function () {
          if (this.name === 'slow.png') await new Promise(resolve => setTimeout(resolve, 800))
          return original.call(this)
        }
      })
      const slow = { ...files.square, name: 'slow.png' }
      await uploadInput.setInputFiles(slow)
      await page.getByRole('button', { name: 'Cancel', exact: true }).click()
      await untilText(filename, files.wide.name)
      await uploadInput.setInputFiles(slow)
      await choose(files.transparent)
      await page.getByRole('button', { name: 'Clear', exact: true }).click()
      await filename.waitFor({ state: 'hidden' })
      const drop = await page.evaluateHandle((bytes) => {
        const data = new DataTransfer()
        data.items.add(new File([new Uint8Array(bytes)], 'dropped.png', { type: 'image/png' }))
        return data
      }, [...files.small.buffer])
      await page.locator('.favicon-entry .file-picker').dispatchEvent('drop', { dataTransfer: drop })
      await untilText(status, english.ready)
      await drop.dispose()
      await new Promise(resolve => setTimeout(resolve, 850))
      await untilText(filename, 'dropped.png')
    })

    for (const { code, htmlLang } of supportedLocales) {
      const response = await open(code)
      const { ui } = faviconCopy[code]
      const { messages } = code === 'en' ? { messages: (await import('../app/i18n/en.ts')).en } : await import(`../app/i18n/${code}.ts`)
      checkStorySsr(await response.text(), code, messages.toolStory.defaultTitle)
      assert.equal(await page.locator('html').getAttribute('lang'), htmlLang)
      assert.equal(await page.locator('.favicon-guide h3').count(), 7)
      await page.evaluate(() => {
        const original = Blob.prototype.arrayBuffer
        Blob.prototype.arrayBuffer = async function () {
          if (this.name?.startsWith('Webify-')) await new Promise(resolve => setTimeout(resolve, 200))
          return original.call(this)
        }
        window.faviconStatuses = []
        const record = () => {
          const text = document.querySelector('[data-favicon-status]')?.textContent
          if (text) window.faviconStatuses.push(text)
        }
        new MutationObserver(record).observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true })
      })
      for (const width of [1440, 768, 390, 320]) {
        const height = { 1440: 1000, 768: 1024, 390: 844, 320: 640 }[width]
        await page.setViewportSize({ width, height })
        await page.locator('.favicon-entry button').waitFor()
        assert.equal(await page.locator('.file-picker-primary').textContent(), ui.pick)
        const box = await page.locator('.favicon-entry').boundingBox()
        assert.ok(box.width <= 960 && Math.abs(box.x * 2 + box.width - width) <= 2, `${code} ${width} loader`)
        await uploadInput.setInputFiles(files.broken)
        await page.getByText(ui.errors.invalid, { exact: true }).waitFor()
        await page.evaluate(() => { window.faviconStatuses.length = 0 })
        await uploadInput.setInputFiles(files.wide)
        await page.getByText(messages.common.readingImage, { exact: true }).waitFor()
        await untilText(status, ui.ready)
        assert.ok(await page.evaluate(text => window.faviconStatuses.includes(text), ui.rendering))
        await untilText(filename, files.wide.name)
        await page.getByLabel(ui.websiteName, { exact: true }).fill('長'.repeat(120))
        await page.getByLabel(ui.shortName, { exact: true }).fill('W'.repeat(40))
        await page.getByText(ui.cover, { exact: true }).click()
        await untilText(status, ui.ready)
        await assertViewport(code, width, 'page')
        assert.ok(await page.locator('.favicon-workspace ~ .tool-story').isVisible())
        await checkStoryLayout(code, width)
        const fit = await page.locator('.favicon-workspace').evaluate((element) => {
          const [previews, settings] = element.children
          return { preview: previews.getBoundingClientRect().toJSON(), settings: settings.getBoundingClientRect().toJSON() }
        })
        assert.ok(width >= 768 ? fit.preview.right < fit.settings.left : fit.preview.bottom < fit.settings.top, `${code} ${width} workspace`)
        await page.getByRole('button', { name: ui.zoom }).click()
        await page.getByRole('dialog').waitFor()
        await assertViewport(code, width, 'dialog')
        if (width === 320) await page.screenshot({ path: join(evidence, `${code}-${width}-original.png`) })
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({ state: 'hidden' })
        await page.getByRole('button', { name: ui.downloadZip, exact: true }).click({ trial: true })
        if (code === 'en' && width === 320) checkPackage(await download(ui.downloadZip, 'favicon-package.zip'))
        await page.locator('.favicon-workspace').screenshot({ path: join(evidence, `${code}-${width}.png`) })
        report.layouts.push({ code, width, height, initial: true, reading: true, rendering: true, corrupt: true, ready: true, preview: true, exportReachable: true })
        await page.getByRole('button', { name: messages.common.clear, exact: true }).click()
      }
    }

    await caseRun('language switch, image category, home filters, related tools and command search', async () => {
      const { en } = await import('../app/i18n/en.ts')
      await page.setViewportSize({ width: 1440, height: 1000 })
      await open()
      await page.getByRole('button', { name: en.nav.languageCurrent.replace('{name}', 'English') }).click()
      await page.getByRole('menuitem', { name: '繁體中文', exact: true }).click()
      await page.waitForURL('**/zh-tw/favicon-generator')
      await untilText(page.locator('h1'), faviconCopy['zh-tw'].tool.content.heading)
      assert.deepEqual(await page.locator('.tool-story-body p').allTextContents(), faviconCopy['zh-tw'].tool.story.paragraphs)
      await page.route(`${origin}/api/tool-stats`, route => route.fulfill({ json: {} }))
      report.homeStatsFixture = true
      await page.goto(`${origin}/`)
      await waitForHydration()
      const homeLink = page.locator('main a[href="/en/favicon-generator"]')
      await homeLink.waitFor()
      await page.getByRole('button', { name: en.homeCategories.image.short, exact: true }).click()
      await homeLink.waitFor()
      await page.getByRole('button', { name: en.homeCategories.video.short, exact: true }).click()
      await homeLink.waitFor({ state: 'hidden' })
      await page.goto(`${origin}/en/image-tools`)
      await homeLink.waitFor()
      await page.goto(`${origin}/en/image-tools/compress-image`)
      await page.locator('.compress-related a[href="/en/favicon-generator"]').waitFor()
      await waitForHydration()
      await page.keyboard.press('Control+k')
      await page.getByRole('searchbox', { name: en.dock.searchLabel }).fill('favicon generator')
      await page.locator('.dockbar-launcher a[href="/en/favicon-generator"]').click()
      await page.waitForURL('**/en/favicon-generator')
      await untilText(page.locator('h1'), faviconCopy.en.tool.content.heading)
    })
  }

  assert.deepEqual(report.unexpected, [], 'Unexpected network requests')
  const markers = [fixtureName, longName, 'dropped.png', 'vector.svg', 'slow.png', 'transparent.png', 'favicon-package.zip']
  assert.ok(!report.requests.some(request => markers.some(marker => request.includes(marker) || request.includes(encodeURIComponent(marker)))), 'No source file data in requests')
  assert.deepEqual(report.errors, [], 'Console and page errors')
}
finally {
  report.requests = [...new Set(report.requests)].sort()
  await writeFile(join(evidence, `${engine}-report.json`), `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
  console.log(`Favicon ${engine} ${report.version}: ${report.cases.length} suites, ${report.layouts.length} workspace layouts, ${report.storyLayouts.length} story layouts and ${report.storySsr.length} SSR locales. Evidence: ${evidence}`)
}
