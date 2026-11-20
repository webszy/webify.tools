import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, firefox, webkit } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { qrGeneratorCopy } from '../app/i18n/qr-generator.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-qr-evidence')
const engine = process.argv[4] ?? 'chrome'
const executablePath = process.env.QR_BROWSER_PATH
const browsers = { chrome: chromium, msedge: chromium, firefox, webkit }
assert.ok(Object.hasOwn(browsers, engine), `Unsupported browser: ${engine}`)
await mkdir(evidence, { recursive: true })

const browser = await browsers[engine].launch({
  timeout: 30_000,
  ...(executablePath ? { executablePath } : ['chrome', 'msedge'].includes(engine) ? { channel: engine } : {}),
})
const report = { origin, engine, version: browser.version(), decodes: [], layouts: [], passed: [], requests: [], errors: [] }
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const scanner = await context.newPage()
await scanner.addScriptTag({ path: createRequire(import.meta.url).resolve('jsqr') })
const page = await context.newPage()
const routePath = code => `/${code}/qr-generator`
const privateMarker = 'WEBIFY_QR_PRIVATE_CANARY'
let onTool = true

await context.route('**/*', (route) => {
  const url = new URL(route.request().url())
  if (!onTool && url.origin === origin && url.pathname === '/api/tool-stats') return route.fulfill({ json: {} })
  if (!['http:', 'https:'].includes(url.protocol) || url.origin === origin) return route.continue()
  return route.fulfill({ contentType: 'application/javascript', body: '' })
})
page.on('request', (request) => {
  if (!onTool || !/^https?:/.test(request.url())) return
  const url = new URL(request.url())
  if (url.origin !== origin || url.pathname.startsWith('/api/') || request.method() !== 'GET'
    || (request.url() + request.postData()).includes(privateMarker)) {
    report.requests.push({ method: request.method(), url: request.url() })
  }
})
page.on('response', (response) => {
  if (onTool && response.status() >= 400) report.errors.push(`HTTP ${response.status()} ${response.url()}`)
})
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error' || /\[i18n\]|hydration.*mismatch/i.test(message.text())) report.errors.push(message.text())
})

function controls(code = 'en') {
  const copy = qrGeneratorCopy[code].ui
  const work = page.locator('.transform-workspace')
  return {
    copy,
    work,
    editor: page.getByRole('textbox', { name: copy.input, exact: true }),
    file: work.locator('input[type="file"]'),
    upload: page.getByRole('button', { name: copy.upload, exact: true }),
    png: page.getByRole('button', { name: copy.downloadPng, exact: true }),
    svg: page.getByRole('button', { name: copy.downloadSvg, exact: true }),
    enlarge: page.getByRole('button', { name: copy.enlarge, exact: true }),
    status: work.locator('p[role="status"]'),
    error: work.getByRole('alert'),
  }
}

async function open(pathname) {
  const response = await page.goto(new URL(pathname, origin).href)
  assert.equal(response.status(), 200, pathname)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}

async function waitForResult(view) {
  await view.enlarge.locator('.image-loader[data-state="ready"]').waitFor()
  assert.equal(await view.status.textContent(), view.copy.ready)
  assert.equal(await view.png.isEnabled() && await view.svg.isEnabled(), true)
}

async function expectDisabled(view) {
  assert.equal(await view.png.isDisabled() && await view.svg.isDisabled(), true)
  assert.equal(await view.enlarge.count(), 0)
}

async function download(view, format) {
  const [file] = await Promise.all([page.waitForEvent('download'), view[format].click()])
  assert.equal(file.suggestedFilename(), `qr-code.${format}`)
  assert.equal(await file.failure(), null)
  return readFile(await file.path())
}

async function scan(bytes, format, expected, label, symbolSide) {
  if (format === 'png') assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  const scanned = await scanner.evaluate(async ({ encoded, format, symbolSide }) => {
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0))
    let modules = symbolSide
    if (format === 'svg') {
      const document = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'image/svg+xml')
      const svg = document.documentElement
      const elements = [...document.querySelectorAll('*')]
      if (document.doctype || elements.map(node => node.localName).join(',') !== 'svg,path,path'
        || svg.namespaceURI !== 'http://www.w3.org/2000/svg'
        || svg.getAttribute('shape-rendering') !== 'crispEdges'
        || elements[1].getAttribute('fill') !== '#FFFFFF' || elements[2].getAttribute('stroke') !== '#000000'
        || elements.some(node => [...node.attributes].some(attribute =>
          !['xmlns', 'width', 'height', 'viewBox', 'shape-rendering', 'fill', 'stroke', 'd'].includes(attribute.name)))) {
        throw new Error('Unexpected SVG structure')
      }
      const [left, top, width, height] = svg.getAttribute('viewBox').split(' ').map(Number)
      modules = width
      if (left !== 0 || top !== 0 || width !== height || width < 29 || width > 185 || (width - 29) % 4) {
        throw new Error('Invalid SVG viewBox')
      }
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: format === 'svg' ? 'image/svg+xml' : 'image/png' }))
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      if (image.naturalWidth !== 1024 || image.naturalHeight !== 1024) throw new Error('Wrong image dimensions')
      const scale = Math.floor(1024 / modules)
      const square = scale * modules
      const size = format === 'svg' ? square : 1024
      const inset = Math.floor((size - square) / 2)
      const start = inset + 4 * scale
      const end = inset + square - 4 * scale - 1
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const context = canvas.getContext('2d', { willReadFrequently: true })
      context.imageSmoothingEnabled = false
      context.drawImage(image, 0, 0, size, size)
      const { data } = context.getImageData(0, 0, size, size)
      for (let row = 0; row < size; row++) {
        for (let column = 0; column < size; column++) {
          const offset = (row * size + column) * 4
          const color = data[offset]
          if ((color !== 0 && color !== 255) || data[offset + 1] !== color || data[offset + 2] !== color || data[offset + 3] !== 255) {
            throw new Error('Image contains pixels outside opaque black and white')
          }
          if (column < start || column > end || row < start || row > end) {
            if (color !== 255) throw new Error('Quiet zone is not white')
          } else {
            const moduleX = start + Math.floor((column - start) / scale) * scale
            const moduleY = start + Math.floor((row - start) / scale) * scale
            if (color !== data[(moduleY * size + moduleX) * 4]) throw new Error('A module crosses the pixel grid')
          }
        }
      }
      if ([start, end].some(column => data[(start * size + column) * 4] !== 0) || data[(end * size + start) * 4] !== 0) {
        throw new Error('The finder patterns do not line up with the quiet zone')
      }
      const decoded = window.jsQR(data, size, size, { inversionAttempts: 'dontInvert' })
      return decoded && { text: decoded.data, bytes: decoded.binaryData, modules }
    }
    finally {
      URL.revokeObjectURL(url)
    }
  }, { encoded: bytes.toString('base64'), format, symbolSide })
  assert.ok(scanned, `${label} ${format} must scan`)
  assert.equal(scanned.text, expected, `${label} ${format} text`)
  assert.deepEqual(Buffer.from(scanned.bytes), Buffer.from(expected, 'utf8'), `${label} ${format} bytes`)
  report.decodes.push({ label, format, version: (scanned.modules - 29) / 4 + 1 })
  return scanned.modules
}

async function verifyDownloads(view, expected, label) {
  await waitForResult(view)
  const svg = await download(view, 'svg')
  const png = await download(view, 'png')
  const modules = await scan(svg, 'svg', expected, label)
  await scan(png, 'png', expected, label, modules)
  if (label === 'multilingual') {
    await writeFile(join(evidence, `${engine}-sample.png`), png)
    await writeFile(join(evidence, `${engine}-sample.svg`), svg)
  }
}

function fixture(name, content) {
  return { name, mimeType: 'text/plain', buffer: Buffer.from(content) }
}

async function checkTextAndFiles(view) {
  const samples = [
    ['multilingual', '  Hello, QR!\n中文・日本語・Español 👩🏽‍💻  '],
    ['url-without-scheme', `example.org/路径?q=one%20two&state=${privateMarker}#part`],
  ]
  if (engine === 'chrome') samples.push(
    ['ascii', 'Hello from Webify.tools'],
    ['url', 'https://example.org/a?x=1&y=%2F#part'],
    ['symbols', '<img src=missing onerror="throw 1"> & !@#%&*() {} \u2028\u2029'],
    ['whitespace', ' \t \n '],
    ['maximum-numeric', '7'.repeat(5596)],
    ['maximum-utf8', '🙂'.repeat(582) + 'abc'],
  )
  for (const [label, value] of samples) {
    await view.editor.fill(value)
    await verifyDownloads(view, value, label)
  }
  await view.editor.fill('🙂'.repeat(583))
  await view.error.getByText(view.copy.generationErrors.tooLong).waitFor()
  await expectDisabled(view)

  const fromFile = `  ${privateMarker} 中文\r\nsecond line\rthird\n  `
  const file = fixture(`${privateMarker}-${'long-name-'.repeat(16)}.TXT`, `\uFEFF${fromFile}`)
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), view.upload.click()])
  await chooser.setFiles(file)
  await verifyDownloads(view, fromFile, 'txt-bom-and-line-endings')
  assert.equal(await view.editor.inputValue(), fromFile.replace(/\r\n?/g, '\n'))
  await view.editor.focus()
  await view.editor.evaluate(element => {
    const lineEnd = element.value.indexOf('\n')
    element.setSelectionRange(lineEnd, lineEnd)
  })
  await page.keyboard.insertText('!')
  const edited = fromFile.replace(' 中文', ' 中文!')
  await verifyDownloads(view, edited, 'txt-edit-preserves-other-line-endings')

  if (engine !== 'chrome') return
  await view.file.setInputFiles(file)
  await verifyDownloads(view, fromFile, 'same-file-reselect')
  const pasted = ' one\r\ntwo\rthree '
  await view.editor.evaluate((element, value) => {
    element.select()
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/plain', value)
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  }, pasted)
  await verifyDownloads(view, pasted, 'clipboard-line-endings')

  for (const [invalid, key] of [
    [fixture('invalid.txt', [0xc3, 0x28]), 'readFailed'],
    [fixture('binary.txt', [0x41, 0, 0x42]), 'readFailed'],
    [fixture('disguised.txt', '%PDF-1.7\n'), 'readFailed'],
    [fixture('wrong.pdf', 'text'), 'type'],
    [fixture('large.txt', Buffer.alloc(64 * 1024 + 1, 0x61)), 'size'],
  ]) {
    await view.file.setInputFiles(invalid)
    await view.error.getByText(view.copy.fileErrors[key], { exact: true }).waitFor()
    assert.equal(await view.editor.inputValue(), pasted.replace(/\r\n?/g, '\n'))
  }
  const long = 'x'.repeat(7000)
  await view.file.setInputFiles(fixture('editable.txt', long))
  await view.error.getByText(view.copy.generationErrors.tooLong).waitFor()
  assert.equal(await view.editor.inputValue(), long)
  await expectDisabled(view)
  await view.editor.fill('Recovered from a long file')
  await verifyDownloads(view, 'Recovered from a long file', 'over-capacity-file-recovery')
  await view.file.setInputFiles(fixture('empty.txt', ''))
  await view.status.getByText(view.copy.empty).waitFor()
  await expectDisabled(view)
  report.passed.push('TXT choose, replace, same-file reselect, invalid type, invalid UTF-8, binary, size, empty and recovery')
}

async function checkRacesAndFailures(view) {
  await page.evaluate(() => {
    const serialize = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      HTMLCanvasElement.prototype.toBlob = serialize
      serialize.call(this, (blob) => { window.finishOldImage = () => callback(blob) }, ...options)
    }
  })
  await view.editor.fill('Old delayed QR')
  await page.waitForFunction(() => typeof window.finishOldImage === 'function')
  await view.editor.fill('Fast intermediate')
  await view.editor.fill('Newest QR')
  await view.status.getByText(view.copy.generating).waitFor()
  await expectDisabled(view)
  await waitForResult(view)
  await page.evaluate(() => window.finishOldImage())
  await verifyDownloads(view, 'Newest QR', 'stale-encode')

  await page.evaluate(() => {
    const read = File.prototype.arrayBuffer
    File.prototype.arrayBuffer = function () {
      if (this.name !== 'slow.txt') return read.call(this)
      return new Promise(resolve => { window.finishOldFile = () => read.call(this).then(resolve) })
    }
  })
  await view.file.setInputFiles(fixture('slow.txt', 'Old delayed file'))
  await view.status.getByText(view.copy.reading).waitFor()
  await expectDisabled(view)
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.evaluate(() => window.finishOldFile())
  assert.equal(await view.editor.inputValue(), '')
  await view.status.getByText(view.copy.empty).waitFor()

  await page.evaluate(() => {
    window.restoreCanvas = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await view.editor.fill('Canvas recovery')
  await view.error.getByText(view.copy.generationErrors.canvasUnavailable).waitFor()
  await expectDisabled(view)
  await page.evaluate(() => { HTMLCanvasElement.prototype.getContext = window.restoreCanvas })
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await waitForResult(view)

  await page.evaluate(() => {
    const create = URL.createObjectURL
    URL.createObjectURL = () => {
      URL.createObjectURL = create
      throw new Error('Synthetic download failure')
    }
  })
  await view.png.click()
  await page.getByText(view.copy.downloadFailed, { exact: true }).waitFor()
  await verifyDownloads(view, 'Canvas recovery', 'download-retry')
  report.passed.push('stale render, cancelled TXT read, unavailable Canvas, failed download and retry')
}

async function checkLayouts() {
  for (const { code, htmlLang, name } of supportedLocales) {
    const tool = qrGeneratorCopy[code]
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(routePath('en'))
    if (code !== 'en') {
      await page.getByRole('button', { name: 'Language: English' }).click()
      await page.getByRole('menuitem', { name, exact: true }).click()
      await page.waitForURL(`**${routePath(code)}`)
    }
    await page.locator(`html[lang="${htmlLang}"]`).waitFor()
    const view = controls(code)
    assert.equal(await page.locator('main h1').textContent(), tool.content.heading)
    assert.equal(await view.editor.getAttribute('placeholder'), tool.ui.placeholder)
    assert.equal(await page.locator('main details').count(), 6)
    for (const item of Object.values(tool.content.faq)) {
      const question = page.locator('main summary').getByText(item.question, { exact: true })
      await question.click()
      await page.getByText(item.answer, { exact: true }).waitFor()
      await question.click()
    }

    for (const [width, height] of [[1440, 900], [768, 900], [390, 844], [320, 740]]) {
      await page.setViewportSize({ width, height })
      await view.status.getByText(view.copy.empty).waitFor()
      await expectDisabled(view)
      await view.editor.fill(`QR ${name} 😀\n${'x'.repeat(140)}`)
      await view.status.getByText(view.copy.generating).waitFor()
      await waitForResult(view)
      await view.work.scrollIntoViewIfNeeded()
      const layout = await view.work.evaluate((workspace) => {
        const [input, output] = [...workspace.querySelectorAll('.transform-panel')].map(panel => panel.getBoundingClientRect())
        const tolerance = 1
        return {
          centred: workspace.getBoundingClientRect().width <= 960 && Math.abs(input.left - (innerWidth - output.right)) <= tolerance,
          overflow: document.documentElement.scrollWidth > innerWidth,
          stacked: output.top > input.top,
          controlsFit: [...workspace.querySelectorAll('.qr-actions button')].every((button) => {
            const box = button.getBoundingClientRect()
            const parent = button.closest('.transform-pane-info').getBoundingClientRect()
            return box.height >= 44 && box.left >= parent.left - tolerance && box.right <= parent.right + tolerance
          }),
        }
      })
      assert.deepEqual(layout, { centred: true, overflow: false, stacked: width < 768, controlsFit: true }, `${code} at ${width}px`)
      await view.upload.click({ trial: true })
      await view.png.click({ trial: true })
      await view.svg.click({ trial: true })
      if (code === 'en' || width === 320) await page.screenshot({ path: join(evidence, `${code}-${width}.png`) })
      await view.enlarge.click()
      const dialog = page.getByRole('dialog')
      const image = dialog.getByRole('img', { name: view.copy.previewAlt })
      await image.waitFor()
      const bounds = await image.boundingBox()
      assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= width + 1 && bounds.y >= -1 && bounds.y + bounds.height <= height + 1)
      if (code === 'en' && [1440, 390].includes(width)) await page.screenshot({ path: join(evidence, `preview-${width}.png`) })
      await page.keyboard.press('Escape')
      await dialog.waitFor({ state: 'hidden' })
      await view.editor.fill('世'.repeat(778))
      await view.error.getByText(view.copy.generationErrors.tooLong).waitFor()
      await expectDisabled(view)
      await view.editor.fill('')
      report.layouts.push({ code, width, ...layout })
    }
  }
}

async function checkDiscovery() {
  onTool = false
  await page.setViewportSize({ width: 1440, height: 900 })
  const path = routePath('en')
  await open('/')
  await page.locator(`main a[href="${path}"]`).waitFor()
  await page.locator('.home-filters').getByRole('button', { name: 'Image', exact: true }).click()
  await page.locator(`main a[href="${path}"]`).waitFor()
  await open('/en/image-tools')
  await page.locator(`main a[href="${path}"]`).waitFor()
  await page.locator('.dockbar-toggle').click()
  await page.locator('.dockbar-search input').fill('QR generator')
  await page.locator(`a.dockbar-tool[href="${path}"]`).click()
  await page.waitForURL(`**${path}`)
  onTool = true
  await controls().editor.waitFor()
  report.passed.push('home and Image filter, category, global search (listing counts use an empty local fixture)')
}

try {
  await open('/qr-generator')
  assert.equal(new URL(page.url()).pathname, routePath('en'))
  const view = controls()
  await view.status.getByText(view.copy.empty).waitFor()
  await expectDisabled(view)
  await checkTextAndFiles(view)
  if (engine === 'chrome') {
    await checkRacesAndFailures(view)
    await checkLayouts()
    await checkDiscovery()
  }
  assert.deepEqual(report.requests, [], 'No API, user data or third-party requests on the QR page')
  assert.deepEqual(report.errors, [], 'No browser console or page errors')
  console.log(`${engine} ${report.version}: ${report.decodes.length} image decodes, ${report.layouts.length} locale/viewport checks.`)
}
catch (error) {
  report.failure = error.message
  await page.screenshot({ path: join(evidence, `${engine}-failure.png`) }).catch(() => {})
  throw error
}
finally {
  await writeFile(join(evidence, `${engine}.json`), `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
}
