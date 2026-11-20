import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { en } from '../app/i18n/en.ts'
import { MARKDOWN_MAX_BYTES } from '../app/processing/markdown-to-html/input.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-markdown-to-html-review')
const toolPath = '/document-tools/markdown-to-html'
const privateMarker = 'markdown-fixture-private-517e'
const remoteImage = `https://preview-fixture.invalid/${privateMarker}.png`
const rasterImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKHsAAAAASUVORK5CYII='
const widths = [1440, 768, 390, 320]
const catalogs = { en }
for (const { code } of supportedLocales) {
  if (code !== 'en') catalogs[code] = (await import(`../app/i18n/${code}.ts`)).messages
}

await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', executablePath: process.env.CHROME_PATH, headless: true })
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 }, acceptDownloads: true, reducedMotion: 'reduce', colorScheme: 'light',
})
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })
const report = {
  origin, browser: `Google Chrome ${browser.version()}`, passed: [], layouts: [], screenshots: [],
  consoleErrors: [], pageErrors: [], unexpectedRequests: [], fixtureRequests: [], fixtureLogs: [], failure: null,
}
await context.route('**/*', async (route) => {
  const request = route.request()
  const target = new URL(request.url())
  if (target.origin === origin || ['blob:', 'data:'].includes(target.protocol)) {
    await route.continue()
  }
  else if (target.hostname === 'www.googletagmanager.com' && !request.frame().url().includes(toolPath)) {
    await route.fulfill({ contentType: 'text/javascript', body: '' })
  }
  else {
    report.unexpectedRequests.push({ url: request.url(), frame: request.frame().url() })
    await route.abort()
  }
})
context.on('request', (request) => {
  if ([request.url(), request.postData(), ...Object.values(request.headers())].some(value => value?.includes(privateMarker))) {
    report.fixtureRequests.push({ method: request.method(), url: request.url() })
  }
})
await context.addInitScript(() => {
  if (window !== window.top) return
  const reads = new Map()
  const files = File.prototype.arrayBuffer
  File.prototype.arrayBuffer = function () {
    const original = files.call(this)
    if (!this.name.startsWith('hold-')) return original
    return new Promise(resolve => reads.set(this.name, () => resolve(original)))
  }
  const urls = new Set()
  const create = URL.createObjectURL.bind(URL)
  const revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = (blob) => {
    const url = create(blob)
    if (blob.type.startsWith('text/html')) urls.add(url)
    return url
  }
  URL.revokeObjectURL = (url) => {
    urls.delete(url)
    revoke(url)
  }
  window.__markdownTest = { reads, urls }
})

const page = await context.newPage()
page.setDefaultTimeout(10_000)
page.on('pageerror', error => report.pageErrors.push(error.message))
page.on('console', (message) => {
  const text = message.text()
  if (message.type() === 'error' || /hydrat.*mismatch/i.test(text)) report.consoleErrors.push(text)
  if (text.includes(privateMarker)) report.fixtureLogs.push(text)
})
const workspace = page.locator('.markdown-tool')
const editor = workspace.locator('textarea')
const fileInput = workspace.locator('input[type=file]')
const code = workspace.locator('.markdown-code code')
const iframe = workspace.locator('iframe.markdown-preview')
const frame = workspace.frameLocator('iframe.markdown-preview')
const button = name => workspace.getByRole('button', { name, exact: true })
const tab = name => workspace.getByRole('tab', { name, exact: true })

function pass(message) {
  report.passed.push(message)
  console.log(`✓ ${message}`)
}

async function visit(locale = 'en', verifySsr = false) {
  const response = await page.goto(`${origin}/${locale}${toolPath}`, { waitUntil: 'domcontentloaded' })
  assert.equal(response?.status(), 200)
  const { ui, tool } = copyFor(locale)
  if (verifySsr) {
    const dom = new JSDOM(await response.text())
    const document = dom.window.document
    const pageMarkup = document.querySelector('.markdown-tool')
    assert.equal(document.title, tool.seoTitle)
    assert.equal(document.documentElement.lang, supportedLocales.find(item => item.code === locale).htmlLang)
    assert.equal(pageMarkup.querySelector('h1')?.textContent, tool.content.heading)
    assert.equal(pageMarkup.querySelector('textarea')?.value, ui.example)
    assert.equal(pageMarkup.querySelector('iframe,.markdown-code'), null)
    assert.equal(pageMarkup.querySelectorAll('.markdown-faq dt').length, 5)
    assert.equal(pageMarkup.querySelectorAll('.markdown-syntax tbody tr').length, 10)
    dom.window.close()
  }
  await code.waitFor()
  assert.equal(await editor.inputValue(), ui.example)
  assert.equal(await workspace.locator('h1').innerText(), tool.content.heading)
}

function copyFor(locale) {
  const catalog = catalogs[locale]
  return { ui: catalog.pages.markdownToHtml, tool: catalog.tools['markdown-to-html'], common: catalog.common }
}

async function waitForCode(fragment) {
  await page.waitForFunction(value => document.querySelector('.markdown-code code')?.textContent.includes(value), fragment)
}

function payload(name, text) {
  return { name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) }
}

async function upload(name, text) {
  await fileInput.setInputFiles(payload(name, text))
}

async function drop(files) {
  const transfer = await page.evaluateHandle((items) => {
    const data = new DataTransfer()
    for (const [name, text] of items) data.items.add(new File([text], name))
    return data
  }, files)
  try {
    await editor.dispatchEvent('dragenter', { dataTransfer: transfer })
    assert.equal(await workspace.locator('.markdown-editor').getAttribute('data-state'), 'drag-active')
    await editor.dispatchEvent('drop', { dataTransfer: transfer })
  }
  finally { await transfer.dispose() }
}

async function releaseRead(name) {
  await page.evaluate(async (file) => {
    const resume = window.__markdownTest.reads.get(file)
    if (!resume) throw new Error('Expected a pending test read')
    window.__markdownTest.reads.delete(file)
    resume()
    await new Promise(resolve => requestAnimationFrame(resolve))
  }, name)
}

async function screenshot(name, focusPreview = false) {
  const path = join(evidence, `${name}.png`)
  if (focusPreview) await iframe.evaluate(element => element.scrollIntoView({ block: 'center' }))
  else await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({
    path, fullPage: !focusPreview, animations: 'disabled',
    style: '#nuxt-devtools-container, nuxt-devtools-frame, nuxt-devtools-inspect-panel { display: none !important; }',
  })
  report.screenshots.push(path)
}

async function checkLayout(locale, width, view) {
  const layout = await workspace.evaluate((root) => {
    const rect = element => {
      const { left, right, top, bottom, width, height } = element.getBoundingClientRect()
      return { left, right, top, bottom, width, height }
    }
    const active = root.querySelector('.markdown-preview,.markdown-code')
    return {
      viewport: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
      root: rect(root), panels: [...root.querySelectorAll('.transform-panel')].map(rect),
      editor: rect(root.querySelector('textarea')), active: rect(active),
      filenameFits: root.querySelector('.markdown-filename').scrollWidth > root.querySelector('.markdown-filename').clientWidth,
      controls: [...root.querySelectorAll('.markdown-editor-actions button,.markdown-output-actions button,[role=tab]')].map(rect),
    }
  })
  const [input, output] = layout.panels
  assert.ok(layout.scrollWidth <= width + 1, `${locale} ${width} ${view}: page overflows`)
  assert.ok(layout.root.width <= 960 && Math.abs(layout.root.left - (layout.viewport - layout.root.right)) <= 1, 'Centered tool container')
  assert.ok(width < 768 ? input.bottom <= output.top : input.right <= output.left && input.top === output.top, 'Responsive panel positions')
  assert.ok(layout.editor.height >= 130 && layout.active.height >= 130, 'Usable independent editor and output')
  assert.ok(layout.filenameFits, 'Long input filename remains ellipsized')
  for (const control of layout.controls) {
    assert.ok(control.height >= 44 && control.width > 0 && control.left >= layout.root.left && control.right <= layout.root.right + 1, 'Controls fit and keep 44px targets')
  }
  if (width <= 390 && view === 'preview') {
    for (const control of await workspace.locator('.markdown-output-actions button').all()) {
      assert.ok(await control.evaluate((element) => {
        element.scrollIntoView({ block: 'center' })
        const box = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
      }), 'Export controls can scroll clear of the Dock')
    }
  }
  report.layouts.push({ locale, width, view, editorHeight: layout.editor.height, outputHeight: layout.active.height })
}

try {
  await visit('en', true)
  const { ui, common } = copyFor('en')
  await button(common.clear).click()
  await workspace.getByText(ui.empty, { exact: true }).waitFor()
  assert.equal(await button(ui.copy).isDisabled(), true)
  assert.equal(await button(ui.download).isDisabled(), true)
  assert.equal(await workspace.locator('.markdown-characters').textContent(), '0 characters')
  await editor.fill('Line')
  await editor.press('End')
  await editor.press('Tab')
  assert.equal(await editor.inputValue(), 'Line\t')
  await editor.press('Escape')
  await editor.press('Tab')
  assert.equal(await editor.evaluate(field => field === document.activeElement), false)
  await page.evaluate(() => navigator.clipboard.writeText('你好 **pasted**'))
  await editor.fill('')
  await editor.press('ControlOrMeta+V')
  await waitForCode('你好 <strong>pasted</strong>')
  await button(ui.loadExample).click()
  await waitForCode('<h1>Hello, Markdown!</h1>')
  pass('SSR, hydration, clear, character counts, example, Tab indentation and clipboard paste')

  const fileName = `${privateMarker}.md`
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(ui.openFile).click()])
  await chooser.setFiles(payload(fileName, '# First file'))
  await waitForCode('<h1>First file</h1>')
  assert.equal(await fileInput.inputValue(), '')
  await upload('second.MARKDOWN', '# Replacement')
  await waitForCode('<h1>Replacement</h1>')
  await upload(fileName, '# First file')
  await waitForCode('<h1>First file</h1>')
  await editor.fill(`# Manual edit ${privateMarker}`)
  await waitForCode('<h1>Manual edit')
  await upload(fileName, '# First file')
  await waitForCode('<h1>First file</h1>')
  await drop([['drop.txt', '# Dragged text']])
  await waitForCode('<h1>Dragged text</h1>')
  await drop([['one.md', 'One'], ['two.md', 'Two']])
  await workspace.getByText(ui.errors.count, { exact: true }).waitFor()
  await upload('wrong.pdf', '# Wrong suffix')
  await workspace.getByText(ui.errors.type, { exact: true }).waitFor()
  await upload('corrupt.md', [0xff, 0x00, 0xff])
  await workspace.getByText(ui.errors.read, { exact: true }).waitFor()
  await upload('oversize.md', Buffer.alloc(MARKDOWN_MAX_BYTES + 1, 97))
  await workspace.getByText(ui.errors.size.replace('{size}', '5'), { exact: true }).waitFor()
  assert.equal(await editor.inputValue(), '# Dragged text')

  await upload('hold-cancel.md', '# Canceled read')
  await workspace.getByText(ui.reading, { exact: true }).waitFor()
  assert.equal(await button(ui.download).isDisabled(), true)
  await button(common.cancel).click()
  await releaseRead('hold-cancel.md')
  assert.equal(await editor.inputValue(), '# Dragged text')
  await upload('hold-replace.md', '# Late read')
  await workspace.getByText(ui.reading, { exact: true }).waitFor()
  await upload('recovery.md', '# Recovered')
  await waitForCode('<h1>Recovered</h1>')
  await releaseRead('hold-replace.md')
  assert.equal(await editor.inputValue(), '# Recovered')
  assert.equal(await workspace.getByRole('alert').count(), 0)
  await upload('empty.txt', '')
  await workspace.getByText(ui.empty, { exact: true }).waitFor()
  await button(common.clear).click()
  assert.equal(await workspace.locator('.markdown-filename').count(), 0)
  pass('Native picker, file replacement and reselection, drag and drop, validation, canceled and out-of-order reads')

  const source = [
    '# 你好 & HTML', '**bold** *italic* ~~old~~', '[safe](https://example.test/guide)',
    `![Remote image](${remoteImage}) ![Local image](./${privateMarker}.png) ![Inline image](${rasterImage})`,
    '- [x] Done\n- [ ] Pending', '| A |\n| --- |\n| B |', '```html\n<a>&中文</a>\n```',
    `<script>${privateMarker}</script>`, `<img src="${remoteImage}" onerror="0">`,
    '<a onclick="0">event</a>', '<svg onload="0"><foreignObject>SVG</foreignObject></svg>',
    `<iframe src="${remoteImage}"></iframe><object data="${remoteImage}"></object><embed src="${remoteImage}">`,
    '[unsafe](javascript:0)', '![Embedded SVG](data:image/svg+xml;base64,PHN2Zy8+)',
  ].join('\n\n')
  await editor.fill(source)
  await waitForCode('<h1>你好 &amp; HTML</h1>')
  const exportedFragment = await code.textContent()
  assert.ok(exportedFragment.includes('&lt;script&gt;'))
  assert.equal(await code.locator('h1, strong, script, img').count(), 0)
  await tab(common.preview).click()
  await frame.getByRole('heading', { name: '你好 & HTML' }).waitFor()
  assert.equal(await iframe.getAttribute('sandbox'), '')
  assert.equal(await iframe.getAttribute('referrerpolicy'), 'no-referrer')
  assert.equal(await iframe.evaluate(element => element.contentDocument === null), true)
  assert.match(await iframe.getAttribute('srcdoc'), /default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'/)
  assert.equal(await frame.locator('script,iframe,object,embed,svg,[onerror],[onclick],[onload],a[href]').count(), 0)
  assert.equal(await frame.locator('img').count(), 1)
  assert.equal(await frame.locator('img').getAttribute('src'), rasterImage)
  assert.equal(await frame.locator('img').evaluate(async (image) => {
    await image.decode()
    return image.naturalWidth
  }), 1)
  assert.deepEqual(await frame.locator('.markdown-blocked-image').allTextContents(), ['Remote image', 'Local image'])
  assert.equal(await frame.locator('input[type=checkbox]:disabled').count(), 2)
  assert.equal(await frame.locator('table tbody td').textContent(), 'B')
  await button(ui.copy).click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), exportedFragment)
  await page.getByText(ui.copied, { exact: true }).waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), button(ui.download).click()])
  const downloaded = await readFile(await download.path(), 'utf8')
  assert.equal(download.suggestedFilename(), 'markdown.html')
  assert.match(downloaded, /^<!DOCTYPE html>\n<html lang="en">/)
  const saved = new JSDOM(downloaded).window.document
  assert.equal(saved.querySelector('meta[charset]').getAttribute('charset'), 'utf-8')
  assert.equal(saved.querySelector('meta[name=viewport]').getAttribute('content'), 'width=device-width, initial-scale=1')
  assert.ok(saved.querySelector('head > style')?.textContent.includes('prefers-color-scheme'))
  assert.ok(downloaded.includes(`\n<body>\n${exportedFragment}\n</body>`))
  assert.equal(saved.querySelector('script,iframe,object,embed,svg,[onerror],[onclick],[onload],[href^="javascript:"]'), null)
  assert.equal(saved.querySelector('a[href]').rel, 'noopener noreferrer')
  assert.equal(saved.querySelector('img[alt="Remote image"]').getAttribute('src'), remoteImage)
  saved.defaultView.close()
  await tab(ui.code).click()
  const large = `${'A paragraph with **bold** and 中文 text.\n\n'.repeat(4200)}## Complete result`
  const start = performance.now()
  await upload('large.md', large)
  await waitForCode('<h2>Complete result</h2>')
  report.largeDocument = { bytes: Buffer.byteLength(large), elapsedMs: Math.round(performance.now() - start) }
  assert.ok(await editor.evaluate(field => field.scrollHeight > field.clientHeight))
  assert.ok(await code.evaluate(element => element.parentElement.scrollHeight > element.parentElement.clientHeight))
  assert.equal(await page.evaluate(() => window.__markdownTest.urls.size), 1)
  await workspace.locator('.tool-page-breadcrumb a').click()
  await page.waitForURL(`${origin}/en/document-tools`)
  assert.equal(await page.evaluate(() => window.__markdownTest.urls.size), 0)
  pass('Inert HTML source and sandboxed preview, clipboard fragment, complete download, large input and Blob URL cleanup')

  for (const locale of supportedLocales) {
    await page.setViewportSize({ width: 1440, height: 960 })
    await visit(locale.code, true)
    const { ui, common } = copyFor(locale.code)
    await upload(`hold-${locale.code}.md`, ui.example)
    await workspace.getByText(ui.reading, { exact: true }).waitFor()
    await releaseRead(`hold-${locale.code}.md`)
    await button(ui.copy).click()
    await page.getByText(ui.copied, { exact: true }).waitFor()
    await page.locator('[data-slot=viewport]').getByRole('button', { name: common.close, exact: true }).click()
    await upload('invalid.md', [0xff])
    await workspace.getByText(ui.errors.read, { exact: true }).waitFor()
    await button(common.clear).click()
    await workspace.getByText(ui.empty, { exact: true }).waitFor()
    await button(ui.loadExample).click()
    await code.waitFor()
    await upload(`${privateMarker}-${'long-filename-'.repeat(14)}.md`, `${ui.example}\n\n${'W'.repeat(256)}`)
    await waitForCode('W'.repeat(256))
    for (const width of widths) {
      await page.setViewportSize({ width, height: 960 })
      await tab(ui.code).click()
      await code.waitFor()
      await checkLayout(locale.code, width, 'code')
      if (locale.code === 'en' && width >= 768) await screenshot(`${locale.code}-${width}-code`)
      await tab(common.preview).click()
      await frame.locator('h1').waitFor()
      await checkLayout(locale.code, width, 'preview')
      if (width === 320 || locale.code === 'en' && width === 390) await screenshot(`${locale.code}-${width}-preview`, true)
    }
  }
  pass('Five localized SSR and hydrated interfaces at 1440, 768, 390 and 320px in both tabs')

  await page.setViewportSize({ width: 390, height: 844 })
  await visit('en')
  await page.getByRole('button', { name: en.nav.languageCurrent.replace('{name}', 'English') }).click()
  await page.getByRole('menuitem', { name: '日本語' }).click()
  await page.waitForURL(`${origin}/ja${toolPath}`)
  await workspace.getByRole('heading', { name: copyFor('ja').tool.content.heading }).waitFor()
  assert.equal(await editor.inputValue(), copyFor('ja').ui.example)
  await page.emulateMedia({ colorScheme: 'dark' })
  await tab(copyFor('ja').common.preview).click()
  await frame.locator('h1').waitFor()
  assert.equal(await workspace.evaluate(element => getComputedStyle(element).colorScheme), 'dark')
  assert.equal(await page.locator('.tools-layout').evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(21, 21, 30)')
  assert.equal(await frame.locator('html').evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(29, 29, 39)')
  await screenshot('ja-390-dark', true)
  await page.emulateMedia({ colorScheme: 'light' })
  pass('Header language switching and a dark editor with dark iframe rendering')

  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto(`${origin}/`)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  const card = page.locator(`main a[href="/en${toolPath}"]`)
  await card.first().waitFor()
  const filters = page.locator('.home-filters')
  await filters.getByRole('button', { name: en.homeCategories.document.short, exact: true }).click()
  assert.equal(await filters.getByRole('button', { name: en.homeCategories.document.short, exact: true }).getAttribute('aria-pressed'), 'true')
  await card.first().waitFor()
  await filters.getByRole('button', { name: en.homeCategories.image.short, exact: true }).click()
  await card.first().waitFor({ state: 'detached' })
  await page.goto(`${origin}/en/document-tools`)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  await card.first().waitFor()
  await page.keyboard.press('Control+k')
  const dock = page.locator('.dockbar-search input')
  assert.equal(await dock.getAttribute('aria-label'), en.dock.searchLabel)
  await dock.fill(en.tools['markdown-to-html'].name)
  await page.locator(`.dockbar-launcher a[href="/en${toolPath}"]`).waitFor()
  await page.keyboard.press('Escape')
  pass('Tool discoverable on the homepage, Document Tools category and command search')

  assert.deepEqual(report.consoleErrors, [], 'Console and hydration errors')
  assert.deepEqual(report.pageErrors, [], 'Uncaught browser errors')
  assert.deepEqual(report.unexpectedRequests, [], 'Unexpected outbound requests')
  assert.deepEqual(report.fixtureRequests, [], 'No fixture name, URL or content leaves the browser')
  assert.deepEqual(report.fixtureLogs, [], 'No fixture data is logged')
}
catch (error) {
  report.failure = error.stack
  await screenshot('failure').catch(() => {})
  throw error
}
finally {
  await browser.close()
  await writeFile(join(evidence, 'browser-report.json'), `${JSON.stringify(report, null, 2)}\n`)
}
