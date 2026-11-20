import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { en } from '../app/i18n/en.ts'
import { fieldExtractorCopy } from '../app/i18n/document-field-extractor.ts'
import { docFixture, fixtureDocx, fixtureExcel, fixtureMark, fixturePdf, viewerFixture } from '../app/processing/document-field-extractor/fixtures.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-document-field-extractor-evidence')
const toolPath = '/document-tools/document-field-extractor'
const widths = [1440, 768, 390, 320]
const report = {
  origin, browser: 'Google Chrome', version: '', passed: [], layouts: [], downloads: [], consoleErrors: [],
  pageErrors: [], httpErrors: [], privateRequests: [], externalRequests: [], privateConsole: [], listingStatsFixtures: 0, failure: null,
}
const fileMark = 'webify-local-document-name-1c6b'
const files = {
  doc: readFileSync(docFixture),
  docx: fixtureDocx(),
  xls: fixtureExcel('xls'),
  xlsx: fixtureExcel('xlsx'),
  pdf: await fixturePdf(),
  txt: Buffer.from(`Caption\nInvoice No: ${fixtureMark}\nMarkup: <img src="https://fixture.invalid/local-only">`),
  md: Buffer.from('**Invoice No:** INV-MD'),
  markdown: Buffer.from('**Invoice No:** INV-MARKDOWN'),
}

mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
})
report.version = browser.version()
const context = await browser.newContext({ acceptDownloads: true, reducedMotion: 'reduce', viewport: { width: 1440, height: 960 } })
await context.grantPermissions(['clipboard-read', 'clipboard-write'])
await context.route('**/*', async (route) => {
  const target = new URL(route.request().url())
  if (target.origin === origin || ['blob:', 'data:'].includes(target.protocol)) await route.continue()
  else {
    report.externalRequests.push(target.href)
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  }
})
context.on('request', (request) => {
  const contents = request.url() + (request.postData() ?? '')
  if (contents.includes(fixtureMark) || contents.includes(fileMark) || contents.includes('INV-001')) {
    report.privateRequests.push({ url: request.url(), method: request.method() })
  }
})
await context.addInitScript(() => {
  const resources = { workers: new Set(), urls: new Set(), held: [], waitFor: '' }
  const NativeWorker = window.Worker
  window.Worker = class extends NativeWorker {
    constructor(...args) {
      super(...args)
      resources.workers.add(this)
    }

    postMessage(...args) {
      if (args[0]?.type === 'process' && args[0].payload?.kind === resources.waitFor) {
        resources.held.push(() => super.postMessage(...args))
      }
      else super.postMessage(...args)
    }

    terminate() {
      resources.workers.delete(this)
      return super.terminate()
    }
  }
  const create = URL.createObjectURL.bind(URL)
  const revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = (blob) => {
    const url = create(blob)
    resources.urls.add(url)
    return url
  }
  URL.revokeObjectURL = (url) => {
    resources.urls.delete(url)
    revoke(url)
  }
  window.__extractorResources = resources
})

const page = await context.newPage()
page.setDefaultTimeout(15000)
page.on('pageerror', error => report.pageErrors.push(error.message))
page.on('response', (response) => {
  if (response.status() >= 400) report.httpErrors.push({ url: response.url(), status: response.status() })
})
page.on('console', (message) => {
  if (message.type() === 'error') report.consoleErrors.push(message.text())
  if (message.text().includes(fixtureMark) || message.text().includes(fileMark)) report.privateConsole.push(message.text())
})

function pass(message) {
  report.passed.push(message)
  console.log(`✓ ${message}`)
}

async function visit(locale = 'en') {
  const response = await page.goto(`${origin}/${locale}${toolPath}`, { waitUntil: 'domcontentloaded' })
  assert.equal(response?.status(), 200)
  await page.waitForFunction(() => {
    const input = document.querySelector('[data-extractor-entry] input[type=file]')
    return input && Object.getOwnPropertySymbols(input).some(symbol => symbol.description === '_vei')
  })
  assert.equal(await page.locator('h1').innerText(), fieldExtractorCopy[locale].tool.name)
}

async function select(format, name = `${fileMark}.${format}`, bytes = files[format]) {
  await page.locator('[data-extractor-entry] input[type=file]').setInputFiles({
    name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes),
  })
}

async function clear(which = 'reset') {
  await page.locator(`[data-extractor-${which}]`).click()
  await page.locator('[data-extractor-entry] input[type=file]').waitFor({ state: 'attached' })
}

async function ready() {
  await page.locator('[data-field-key]').first().waitFor()
}

async function field(index, key, label, options = {}) {
  const row = page.locator('[data-extractor-field]').nth(index)
  if (index >= await page.locator('[data-extractor-field]').count()) await page.locator('[data-add-field]').click()
  await row.locator('[data-field-key]').fill(key)
  await row.locator('[data-field-label]').fill(label)
  if (options.mode) await row.locator('[data-field-mode]').selectOption(options.mode)
  if (options.scope) await row.locator('[data-field-scope]').selectOption(options.scope)
  if (options.aliases) await row.locator('[data-field-aliases]').fill(options.aliases)
  if (options.direction) await row.locator('[data-field-direction]').selectOption(options.direction)
  if (options.ref) await row.locator('[data-field-reference]').fill(options.ref)
  if (options.headerRow) await row.locator('[data-field-header-row]').fill(String(options.headerRow))
  if (options.targetRow) await row.locator('[data-field-target-row]').fill(String(options.targetRow))
}

async function submit() {
  await page.locator('[data-extractor-submit]').click()
  await page.locator('[data-extractor-results]').waitFor()
}

async function download(expected) {
  const [item] = await Promise.all([page.waitForEvent('download'), page.locator('[data-extractor-download]').click()])
  assert.match(item.suggestedFilename(), /-fields\.json$/)
  assert.deepEqual(JSON.parse(readFileSync(await item.path(), 'utf8')), expected)
  report.downloads.push({ filename: item.suggestedFilename(), fields: Object.keys(expected) })
}

async function hold(kind) {
  await page.evaluate((key) => { window.__extractorResources.waitFor = key }, kind)
}

async function release(deliver = true) {
  await page.evaluate((run) => {
    const resources = window.__extractorResources
    resources.waitFor = ''
    const held = resources.held.splice(0)
    if (run) held.forEach(send => send())
  }, deliver)
}

async function layout(locale, state, width, screenshot = false) {
  await page.setViewportSize({ width, height: 960 })
  await page.evaluate(() => window.scrollTo(0, 0))
  const dimensions = await page.evaluate(() => {
    const workspace = document.querySelector('.extractor-workspace')
    const entry = document.querySelector('[data-extractor-entry]')?.getBoundingClientRect()
    const within = element => element.getBoundingClientRect().left >= -1 && element.getBoundingClientRect().right <= innerWidth + 1
    const outside = [...workspace.querySelectorAll('button, input:not([type=file]), select, summary')]
      .filter(element => element.getClientRects().length && (!element.closest('details') || element.matches('summary') || element.closest('details').open))
      .filter(element => !within(element))
      .map(element => element.textContent?.trim().slice(0, 80))
    return { scrollWidth: document.documentElement.scrollWidth, screen: innerWidth, outside, entry: entry && { width: entry.width, left: entry.left } }
  })
  assert.equal(dimensions.scrollWidth, dimensions.screen, `${locale} ${state} ${width} overflow`)
  assert.deepEqual(dimensions.outside, [], `${locale} ${state} ${width} hidden controls`)
  if (dimensions.entry) {
    assert.ok(dimensions.entry.width <= 960)
    assert.ok(Math.abs((dimensions.screen - dimensions.entry.width) / 2 - dimensions.entry.left) <= 2)
  }
  report.layouts.push({ locale, state, width })
  if (screenshot) await page.screenshot({ path: join(evidence, `${locale}-${state}-${width}.png`), fullPage: true })
}

try {
  await visit()
  for (const format of Object.keys(files)) {
    await select(format)
    await ready()
    const excel = format.startsWith('xls')
    assert.equal(await page.locator('[data-field-direction]').count(), excel ? 1 : 0)
    if (format === 'pdf') {
      assert.equal(await page.locator('[data-field-scope] option').count(), 3)
      assert.equal(await page.locator('[data-field-mode] option').count(), 2)
    }
    const word = format.startsWith('doc')
    await field(0, 'invoice', word ? 'Country' : 'Invoice No', excel ? { scope: 'Main', direction: 'right' } : format === 'pdf' ? { scope: '2' } : {})
    if (format === 'txt') await field(1, 'markup', 'Markup')
    await submit()
    assert.equal(await page.locator('[data-field-status="matched"]').count(), format === 'txt' ? 2 : 1)
    const expected = {
      doc: 'Canada', docx: 'Canada', xls: 'INV-001', xlsx: 'INV-001', pdf: 'INV-002', txt: fixtureMark, md: 'INV-MD', markdown: 'INV-MARKDOWN',
    }
    if (word) assert.match(await page.locator('[data-extractor-results]').innerText(), /Table 2 · row 2 · column 1/)
    if (excel) assert.match(await page.locator('[data-extractor-results]').innerText(), /Main!B1/)
    if (format === 'txt') {
      assert.equal(await page.locator('.extractor-workspace img').count(), 0)
      assert.match(await page.locator('[data-extractor-results]').innerText(), /<img src="https:\/\/fixture.invalid\/local-only">/)
    }
    await download({ invoice: expected[format], ...format === 'txt' ? { markup: '<img src="https://fixture.invalid/local-only">' } : {} })
    await clear()
  }
  pass('All eight extensions parsed in Chrome with verified JSON downloads and source locations')

  await select('xlsx')
  await ready()
  await field(0, 'invoice', 'Invoice No', { direction: 'right' })
  await field(1, 'country', 'Wrong label', { direction: 'below', aliases: 'Country' })
  await field(2, 'merged', 'Merged', { direction: 'right' })
  await field(3, 'code', 'Code', { mode: 'header', headerRow: 5, targetRow: 7 })
  await field(4, 'false', '', { mode: 'reference', ref: 'Main!C12' })
  await field(5, 'zero', '', { mode: 'reference', ref: 'Main!B12' })
  await field(6, 'formula', '', { mode: 'reference', ref: 'Main!B13' })
  await field(7, 'missingFormula', '', { mode: 'reference', ref: 'Main!C13' })
  await field(8, 'blank', '', { mode: 'reference', ref: 'Main!E12' })
  await field(9, 'invalid', '', { mode: 'reference', ref: 'Missing!B3' })
  await submit()
  assert.equal(await page.locator('[data-field-status=ambiguous]').count(), 1)
  assert.equal(await page.locator('[data-field-status=error]').count(), 2)
  assert.equal(await page.locator('[data-field-status=missing]').count(), 1)
  assert.ok(await page.locator('[data-extractor-download]').isDisabled())
  const candidates = page.locator('[data-candidate-select]')
  assert.match(await candidates.innerText(), /Q1 O'Brien!B1/)
  await candidates.selectOption('1')
  const expected = { invoice: 'INV-002', country: 'Canada', merged: 'MERGE-4', code: 'REF-3', false: 'false', zero: '0', formula: '7', missingFormula: null, blank: null, invalid: null }
  await page.locator('[data-extractor-copy]').click()
  await page.getByText(fieldExtractorCopy.en.ui.copied, { exact: true }).waitFor()
  assert.deepEqual(JSON.parse(await page.evaluate(() => navigator.clipboard.readText())), expected)
  await download(expected)
  await page.locator('[data-field-scope]').first().selectOption('Main')
  assert.equal(await page.locator('[data-extractor-results]').count(), 0)
  await submit()
  assert.equal(await page.locator('[data-field-status=ambiguous]').count(), 0)
  await download({ ...expected, invoice: 'INV-001' })
  await clear()
  pass('Excel references, aliases, scopes, header rows, values, ambiguity resolution, copy and download')

  const errors = [
    ['doc', Buffer.from('not a DOC'), 'invalidFile'],
    ['pdf', viewerFixture('scanned.pdf'), 'noText'],
    ['docx', Buffer.alloc(0), 'empty'],
    ['xlsx', Buffer.alloc(10 * 1024 * 1024 + 1), 'tooLarge'],
  ]
  for (const [format, bytes, key] of errors) {
    await select(format, `${fileMark}.${format}`, bytes)
    await page.getByText(fieldExtractorCopy.en.ui.error[key], { exact: true }).waitFor()
  }
  await hold('open')
  await select('docx')
  await page.locator('[data-extractor-stage]').waitFor()
  await clear('cancel')
  await release(false)
  assert.equal(await page.evaluate(() => window.__extractorResources.workers.size), 0)
  await select('docx')
  await ready()
  await clear('replace')
  await select('docx')
  await ready()
  await field(0, 'client', 'Client')
  await hold('match')
  await page.locator('[data-extractor-submit]').click()
  await clear('cancel')
  await release(false)
  await select('doc')
  await ready()
  await submit()
  await download({ client: 'Northwind' })
  await clear()
  await page.waitForFunction(() => !window.__extractorResources.workers.size && !window.__extractorResources.urls.size)
  pass('Invalid, scanned, empty and oversized files recover. Cancel, replace, same-file reselect and clear release resources')

  for (const { code, htmlLang } of supportedLocales) {
    await visit(code)
    const copy = fieldExtractorCopy[code]
    assert.equal(await page.locator('html').getAttribute('lang'), htmlLang)
    for (const width of widths) await layout(code, 'idle', width, width === 1440 || width === 320)
    await select('xlsx', `${fileMark}.xlsx`, Buffer.from('invalid'))
    await page.getByText(copy.ui.error.invalidFile, { exact: true }).waitFor()
    for (const width of widths) await layout(code, 'error', width)
    await hold('open')
    await select('xlsx', `${fileMark}-${'长いファイル名-'.repeat(13)}.xlsx`)
    await page.getByText(copy.ui.reading, { exact: true }).waitFor()
    for (const width of widths) await layout(code, 'reading', width)
    await release()
    await ready()
    await field(0, 'invoice', 'Invoice No', { direction: 'right' })
    await hold('match')
    await page.locator('[data-extractor-submit]').click()
    await page.getByText(copy.ui.matching, { exact: true }).waitFor()
    for (const width of widths) await layout(code, 'matching', width)
    await release()
    await page.locator('[data-field-status=ambiguous]').waitFor()
    await page.getByText(copy.ui.status.ambiguous, { exact: true }).waitFor()
    for (const width of widths) await layout(code, 'review', width, width === 390)
    await page.locator('[data-candidate-select]').selectOption('1')
    await page.getByText(copy.ui.status.matched, { exact: true }).waitFor()
    await page.locator('.json-preview summary').click()
    await page.locator('.extract-preview summary').click()
    for (const width of widths) await layout(code, 'matched', width, true)
    await download({ invoice: 'INV-002' })
  }
  pass('Five languages checked in six states at 1440, 768, 390 and 320 pixels')

  await page.setViewportSize({ width: 1440, height: 960 })
  for (const { code, name } of supportedLocales) {
    await page.locator('header button[aria-haspopup=menu]').last().click()
    await page.getByRole('menuitem', { name, exact: true }).click()
    await page.waitForURL(`${origin}/${code}${toolPath}`)
    assert.equal(await page.locator('h1').innerText(), fieldExtractorCopy[code].tool.name)
  }
  assert.deepEqual(report.externalRequests, [], 'The extractor and its localized routes do not start third-party requests')
  await visit()
  await select('xlsx')
  await ready()
  await page.route(`${origin}/api/tool-stats`, (route) => {
    report.listingStatsFixtures++
    return route.fulfill({ json: {} })
  })
  await page.locator('.tool-page-breadcrumb a').click()
  await page.waitForURL(`${origin}/en/document-tools`)
  await page.waitForFunction(() => !window.__extractorResources.workers.size && !window.__extractorResources.urls.size)
  await page.locator(`main a[href="/en${toolPath}"]`).first().waitFor()
  await page.goto(origin, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  const home = page.locator(`main a[href="/en${toolPath}"]`).first()
  await home.waitFor()
  await page.getByRole('button', { name: en.homeCategories.document.short, exact: true }).click()
  await home.waitFor()
  await page.locator('.dockbar-toggle').click()
  await page.locator('.dockbar-search input').fill('Document Field Extractor')
  await page.locator(`a.dockbar-tool[href="/en${toolPath}"]`).click()
  await page.waitForURL(`${origin}/en${toolPath}`)
  assert.equal(await page.locator('h1').innerText(), fieldExtractorCopy.en.tool.name)
  pass('Language switch, category listing, homepage filter and Dock search expose the tool')

  assert.deepEqual(report.privateRequests, [])
  assert.deepEqual(report.privateConsole, [])
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.httpErrors, [])
  assert.deepEqual(report.externalRequests.filter(url => !/^https:\/\/www\.googletagmanager\.com\/gtag\/js\?/.test(url)), [])
  pass('No private data requests, document-triggered remote loads, console errors or page exceptions')
}
catch (error) {
  report.failure = String(error.stack ?? error)
  await page.screenshot({ path: join(evidence, 'failure.png'), fullPage: true }).catch(() => {})
  throw error
}
finally {
  writeFileSync(join(evidence, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
}
