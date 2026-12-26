import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { closeBrowser, evidenceDirectory, localOrigin, openTestPage } from './lib/local-e2e.mjs'
import * as XLSX from 'xlsx'
import { supportedLocales } from '../app/config/locales.ts'
import { sensitiveRedactorCopy } from '../app/i18n/sensitive-redactor.ts'
import { defaultRedactionOptions } from '../app/processing/redaction/types.ts'
import { prepareFile, scanDocument, exportDocument } from '../app/processing/redaction/file-adapters/index.ts'
import { decodeText } from '../app/processing/redaction/file-adapters/encoding.ts'
import { readOfficeZip } from '../app/processing/redaction/file-adapters/archive.ts'

const origin = localOrigin(process.argv[2])
const evidence = evidenceDirectory('sensitive-redactors', process.argv[3])
mkdirSync(join(evidence, 'downloads'), { recursive: true })
const fixtures = resolve('app/processing/redaction/fixtures')
const report = { origin, browser: 'Google Chrome', cases: [], downloads: [], responsive: [], screenshots: [], requests: [], privateRequests: [], externalRequests: [], pageErrors: [], consoleErrors: [], httpErrors: [] }
const { browser, page } = await openTestPage(origin, { viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] }, async context => {
  context.on('weberror', event => report.pageErrors.push(event.error().message))
  context.on('request', request => {
    const url = new URL(request.url())
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) report.externalRequests.push(url.origin)
  })
  context.on('request', request => {
    const item = { url: request.url(), method: request.method(), body: request.postData() }
    if (/redactor-private|fictional@example|fictional-test-password|fictional-hidden-secret/.test(item.url + (item.body ?? ''))) report.privateRequests.push(item)
    if (!request.url().includes('/_nuxt/')) report.requests.push(item)
  })
  await context.addInitScript(() => {
    const state = { workers: new Set(), urls: new Set(), copies: 0, downloads: 0 }
    window.__redactionAudit = state
    const NativeWorker = Worker
    window.Worker = class extends NativeWorker {
      constructor(...args) { super(...args); state.workers.add(this) }
      terminate() { state.workers.delete(this); return super.terminate() }
    }
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = blob => { const url = create(blob); state.urls.add(url); return url }
    URL.revokeObjectURL = url => { state.urls.delete(url); revoke(url) }
    // The initial about:blank document has no Clipboard API.
    if (!isSecureContext || !navigator.clipboard?.writeText) return
    const write = navigator.clipboard.writeText.bind(navigator.clipboard)
    navigator.clipboard.writeText = value => { state.copies++; return write(value) }
  })
})
report.browserVersion = browser.version()
page.setDefaultTimeout(20000)
page.on('console', message => { if (message.type() === 'error' || /\[i18n\]|Hydration.*mismatch/.test(message.text())) report.consoleErrors.push(message.text()) })
page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ url: response.url(), status: response.status() }) })
const pass = name => { report.cases.push(name); console.log(`PASS ${name}`) }
const input = () => page.locator('[data-redaction-input]')
const output = () => page.locator('[data-redaction-output]')
const fileInput = () => page.locator('input[type=file]')
const submit = () => page.locator('form button[type=submit]')
const synthetic = (name, text) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.isBuffer(text) ? text : Buffer.from(text) })
async function open(code, kind) {
  const response = await page.goto(`${origin}/${code}/privacy-tools/sensitive-${kind}-redactor`, { waitUntil: 'networkidle' })
  assert.equal(response.status(), 200)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  assert.ok(await page.evaluate(() => isSecureContext && !!navigator.clipboard?.writeText), 'Real Clipboard API required on the tool page')
  assert.equal(await page.locator('h1').innerText(), sensitiveRedactorCopy[code][kind].name)
  assert.equal(await page.locator('script[src*="googletagmanager"]').count(), 0)
  assert.equal(await page.locator('.tool-open-pixel').count(), 0)
}
async function click(locator) {
  await locator.evaluate(element => element.scrollIntoView({ block: 'center' }))
  assert.ok(await locator.evaluate(element => { const r = element.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return hit === element || element.contains(hit) }), 'Control must not be covered by Dock or header')
  await locator.click()
}
async function waitOutput(expected) {
  await page.waitForFunction(value => document.querySelector('[data-redaction-output]')?.value === value, expected)
}
async function assertPrivate() {
  assert.equal(report.privateRequests.length, 0)
  assert.ok(!(await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage), document.cookie, location.href].join(' '))).match(/redactor-private|fictional@example|fictional-test-password/))
  assert.equal(await page.evaluate(() => globalThis.__redactorExecuted === true), false)
}
async function scan(code = 'en') {
  await click(submit())
  await page.waitForFunction(() => ['review', 'error'].includes(document.querySelector('.review-panel')?.dataset.state))
  assert.equal(await page.locator('.review-panel').getAttribute('data-state'), 'review', await page.locator('.review-panel').innerText())
  const confirmation = page.locator('.rebuild-confirmation input')
  if (await confirmation.count()) {
    assert.equal(await page.getByRole('button', { name: sensitiveRedactorCopy[code].ui.apply, exact: true }).isDisabled(), true)
    await confirmation.check()
  }
}
async function apply(code = 'en') {
  await click(page.getByRole('button', { name: sensitiveRedactorCopy[code].ui.apply, exact: true }))
  await page.waitForFunction(() => ['completed', 'error'].includes(document.querySelector('.review-panel')?.dataset.state))
  assert.equal(await page.locator('.review-panel').getAttribute('data-state'), 'completed', await page.locator('.review-panel').innerText())
}
async function download(code = 'en', label = 'file') {
  const [item] = await Promise.all([page.waitForEvent('download'), click(page.getByRole('button', { name: sensitiveRedactorCopy[code].ui.download, exact: true }))])
  const path = join(evidence, 'downloads', `${label}-${item.suggestedFilename()}`)
  await item.saveAs(path)
  const bytes = new Uint8Array(readFileSync(path))
  report.downloads.push({ name: item.suggestedFilename(), path, bytes: bytes.length })
  return { name: item.suggestedFilename(), bytes }
}
async function resetFile(code = 'en') {
  await click(page.getByRole('button', { name: sensitiveRedactorCopy[code].ui.anotherFile, exact: true }))
  assert.equal(await page.locator('.file-picker').getAttribute('data-state'), 'idle')
  assert.deepEqual(await page.evaluate(() => ({ workers: window.__redactionAudit.workers.size, urls: window.__redactionAudit.urls.size })), { workers: 0, urls: 0 })
}
async function compareDownload(format, bytes, name) {
  const original = new File([new Uint8Array(readFileSync(join(fixtures, `sample.${format}`)))], `sample.${format}`)
  const doc = await prepareFile(original), matches = scanDocument(doc, defaultRedactionOptions()).matches
  const expected = await exportDocument(doc, matches, {}, defaultRedactionOptions(), true)
  assert.ok(name.endsWith(`.redacted.${expected.outputFormat}`))
  const parsed = await prepareFile(new File([bytes], name)), expectedParsed = await prepareFile(new File([expected.bytes], name))
  assert.deepEqual(parsed.segments.map(segment => segment.text), expectedParsed.segments.map(segment => segment.text))
  if (['txt', 'md', 'log', 'json', 'csv'].includes(format)) {
    const actual = decodeText(bytes)
    assert.deepEqual(actual, decodeText(expected.bytes))
    assert.ok(!actual.text.includes('fictional@example.com'))
    if (format === 'json') assert.ok(actual.text.includes('900719925474099312345'))
  }
  else if (expected.outputFormat === 'docx') {
    const parts = readOfficeZip(bytes)
    assert.equal(parts.size, 3)
    const raw = [...parts.values()].map(value => new TextDecoder().decode(value)).join('')
    assert.ok(!/fictional@|fictional-hidden-secret|13800138000/.test(raw))
    const mammoth = await import('mammoth/mammoth.browser.js')
    const actual = await mammoth.default.extractRawText({ arrayBuffer: bytes.slice().buffer })
    assert.ok(actual.value.includes('[REDACTED]'))
  }
  else {
    const book = XLSX.read(bytes, { type: 'array', cellFormula: true })
    assert.equal(book.Sheets.Hidden.A1.v, '[REDACTED]')
    assert.equal(book.Workbook.Sheets[1].Hidden, 1)
    assert.equal(book.Sheets.Main.A3.v, 42)
    assert.equal(book.Sheets.Main.B3.v, true)
    assert.equal(book.Sheets.Main.C1.f, undefined)
    assert.equal(book.Sheets.Main.A2.c, undefined)
    assert.equal(book.Sheets.Main.A2.l, undefined)
  }
}
async function layout(code, kind, width, height, state) {
  const measured = await page.evaluate(() => {
    const elements = [...document.querySelectorAll('.editor-panel,.redaction-options,.selected-file,.review-panel,.export-panel,form button,form textarea,form input:not([type=file])')]
    const overflow = elements.filter(element => { const r = element.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1) }).map(element => element.className)
    const picker = document.querySelector('.file-entry')?.getBoundingClientRect()
    const panels = [...document.querySelectorAll('.editor-panel')].map(element => { const r = element.getBoundingClientRect(); return { width: r.width, height: r.height, top: r.top } })
    return { scrollWidth: document.documentElement.scrollWidth, overflow, picker: picker && { width: picker.width, left: picker.left, right: picker.right }, panels }
  })
  assert.ok(measured.scrollWidth <= width + 1, `${code}/${kind}/${width}/${state}: horizontal overflow`)
  assert.deepEqual(measured.overflow, [], `${code}/${kind}/${width}/${state}: control overflow`)
  if (kind === 'file' && state === 'initial') { assert.ok(measured.picker.width <= 960); assert.ok(Math.abs(measured.picker.left - (width - measured.picker.right)) < 2) }
  if (kind === 'text' && width >= 768) { assert.ok(Math.abs(measured.panels[0].width - measured.panels[1].width) < 2); assert.ok(Math.abs(measured.panels[0].height - measured.panels[1].height) < 2) }
  if (kind === 'text' && width < 768) assert.ok(measured.panels[1].top > measured.panels[0].top)
  report.responsive.push({ code, kind, width, height, state, ...measured })
}
async function screenshot(code, kind, width) {
  if (code !== 'en' && width !== 320) return
  const path = join(evidence, `${code}-${kind}-${width}.png`)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path, fullPage: true, style: '#nuxt-devtools-container {display:none!important}' })
  report.screenshots.push(path)
}

try {
  for (const { code } of supportedLocales) {
    const ui = sensitiveRedactorCopy[code].ui
    await open(code, 'text')
    assert.equal(await page.getByRole('button', { name: ui.copyResult, exact: true }).isDisabled(), true)
    const text = '😀  Email: fictional@example.com\r\nCard: 4111 1111 1111 1111\nPhone: 138 0013 8000\nIP: 192.168.1.100\npassword: "fictional-test-password"'
    const normalized = text.replaceAll('\r\n', '\n')
    const expected = '😀  Email: [REDACTED]\nCard: [REDACTED]\nPhone: [REDACTED]\nIP: [REDACTED]\npassword: "[REDACTED]"'
    const requestsBefore = report.requests.length
    await input().fill(text)
    await waitOutput(expected)
    assert.equal(await input().inputValue(), normalized)
    assert.equal(await page.locator('.match-list li').count(), 5)
    assert.ok((await page.locator('[data-character-count]').innerText()).includes([...normalized].length.toLocaleString(code)))
    await page.locator('.match-list input').first().uncheck()
    await page.waitForFunction(() => document.querySelector('[data-redaction-output]')?.value.includes('fictional@example.com'))
    await click(page.getByRole('button', { name: ui.selectAll, exact: true }))
    await waitOutput(expected)
    await page.locator('input[value=partial]').check()
    await page.waitForFunction(() => document.querySelector('[data-redaction-output]')?.value.includes('•••• •••• •••• 1111'))
    await page.locator('input[value=custom]').check()
    await page.getByLabel(ui.replacementLabel, { exact: true }).fill('[PRIVATE]')
    await waitOutput(expected.replaceAll('[REDACTED]', '[PRIVATE]'))
    await click(page.getByRole('button', { name: ui.copyResult, exact: true }))
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected.replaceAll('[REDACTED]', '[PRIVATE]'))
    await input().fill('😀 private phrase')
    await page.locator('input[value=replace]').check()
    await waitOutput('😀 private phrase')
    assert.ok((await page.locator('.action-notice').innerText()).includes(ui.noSensitive))
    await input().evaluate(element => { element.focus(); element.setSelectionRange(3, 17); element.dispatchEvent(new Event('select', { bubbles: true })) })
    await click(page.getByRole('button', { name: ui.manual, exact: true }))
    await waitOutput('😀 [REDACTED]')
    assert.equal(report.requests.length, requestsBefore, 'Typing, settings and redaction must not issue API requests')
    await click(page.getByRole('button', { name: ui.clearAll, exact: true }))
    assert.equal(await input().inputValue(), '')
    assert.equal(await output().count(), 0)
    assert.equal(await page.locator('.redaction-options input[type=checkbox]:checked').count(), 5)
    for (const checkbox of await page.locator('.redaction-options input[type=checkbox]').all()) await checkbox.uncheck()
    await input().fill('fictional@example.com')
    await page.locator('.review-panel[data-state=error]').waitFor()
    assert.ok((await page.locator('.review-panel').innerText()).includes(ui.errors.noTypes))
    assert.equal(await page.getByRole('button', { name: ui.copyResult, exact: true }).isDisabled(), true)
    await click(page.getByRole('button', { name: ui.clearAll, exact: true }))
    await assertPrivate()
    pass(`${code}: real live output, rules, Keep/Redact, partial/custom, manual Unicode selection, clipboard, clear`)
  }
  await open('en', 'text')
  const long = 'redactor-private-long-data '.repeat(60000) + ' fictional@example.com'
  await input().evaluate((element, value) => { element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })) }, long)
  await page.waitForFunction(() => window.__redactionAudit.workers.size > 0)
  await input().evaluate(element => { element.value = 'New: fictional@example.com'; element.dispatchEvent(new Event('input', { bubbles: true })) })
  await waitOutput('New: [REDACTED]')
  assert.equal(await page.evaluate(() => window.__redactionAudit.workers.size), 0)
  pass('Long text uses a Worker; replacement cancels stale work and releases it')

  await open('en', 'file')
  for (const format of ['txt', 'md', 'log', 'json', 'csv', 'docx', 'xlsx', 'xls', 'doc']) {
    await fileInput().setInputFiles(join(fixtures, `sample.${format}`))
    await scan()
    const count = await page.locator('.match-list li').count()
    assert.ok(count > 0)
    await apply()
    const downloaded = await download('en', format)
    await compareDownload(format, downloaded.bytes, downloaded.name)
    assert.equal(await page.evaluate(() => window.__redactionAudit.workers.size), 1)
    await resetFile()
    await assertPrivate()
    pass(`${format}: real scan/review/export, compatibility confirmation, downloaded content and structure validated`)
  }
  for (const format of ['doc', 'docx', 'xls', 'xlsx']) {
    await fileInput().setInputFiles(join(fixtures, `encrypted.${format}`))
    await click(submit())
    await page.locator('.review-panel[data-state=error]').waitFor()
    assert.ok((await page.locator('.review-panel').innerText()).includes(sensitiveRedactorCopy.en.ui.errors.encrypted))
    assert.equal(await page.getByRole('button', { name: sensitiveRedactorCopy.en.ui.download, exact: true }).isDisabled(), true)
    assert.equal(await page.evaluate(() => window.__redactionAudit.workers.size), 0)
    await resetFile()
  }
  pass('Real encrypted DOC, DOCX, XLS and XLSX fail safely with disabled download')
  for (const [name, data] of [['bad.json', '{bad}'], ['bad.csv', '"unclosed'], ['fake.docx', 'not a zip'], ['bad.txt', Buffer.from([0xff, 0xff, 0xff])]]) {
    await fileInput().setInputFiles(synthetic(`redactor-private-${name}`, data))
    await click(submit())
    await page.locator('.review-panel[data-state=error]').waitFor()
    assert.equal(await page.getByRole('button', { name: sensitiveRedactorCopy.en.ui.download, exact: true }).isDisabled(), true)
    await resetFile()
  }
  await fileInput().setInputFiles(synthetic('redactor-private-empty.txt', ''))
  await page.locator('.review-panel[data-state=error]').waitFor()
  await fileInput().setInputFiles(synthetic('redactor-private-large.txt', Buffer.alloc(10 * 1024 * 1024 + 1, 65)))
  assert.ok((await page.locator('.review-panel').innerText()).includes(sensitiveRedactorCopy.en.ui.errors.tooLarge))
  await fileInput().setInputFiles(synthetic('redactor-private-cancel.txt', 'x'.repeat(1_900_000)))
  await click(submit())
  await page.locator('.scan-actions button[type=button]').click()
  assert.equal(await page.evaluate(() => window.__redactionAudit.workers.size), 0)
  await fileInput().setInputFiles(join(fixtures, 'sample.txt'))
  await scan(); await apply(); await resetFile()
  pass('Malformed files, invalid encoding, size/empty errors, cancellation and recovery')

  for (const { code } of supportedLocales) {
    const ui = sensitiveRedactorCopy[code].ui
    for (const [width, height] of [[1440, 1000], [1366, 768], [768, 1024], [390, 844], [320, 740]]) {
      await page.setViewportSize({ width, height })
      for (const kind of ['text', 'file']) {
        await open(code, kind)
        await layout(code, kind, width, height, 'initial')
        if (kind === 'text') {
          await input().fill('fictional@example.com\npassword: fictional-test-password')
          await waitOutput('[REDACTED]\npassword: [REDACTED]')
          await page.locator('input[value=custom]').check()
          await page.getByLabel(ui.replacementLabel, { exact: true }).fill('[PRIVATE]')
          await waitOutput('[PRIVATE]\npassword: [PRIVATE]')
        }
        else {
          await fileInput().setInputFiles(synthetic(`redactor-private-${'very-long-name-'.repeat(10)}.txt`, 'fictional@example.com\npassword: fictional-test-password'))
          await scan(code)
          await apply(code)
          if (width === 390) await download(code, `mobile-${code}`)
        }
        await layout(code, kind, width, height, 'success')
        await screenshot(code, kind, width)
        if (kind === 'file') {
          await fileInput().setInputFiles(synthetic('redactor-private-broken.json', '{bad}'))
          await click(submit()); await page.locator('.review-panel[data-state=error]').waitFor()
          await layout(code, kind, width, height, 'error')
        }
        await assertPrivate()
      }
      pass(`${code}: ${width}×${height} initial/success/error, long names and unobscured actions`)
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await open('en', 'file')
  // Real drag/drop, repeat choice and Keep decisions in file export.
  await page.locator('.file-picker').evaluate(element => {
    const data = new DataTransfer(); data.items.add(new File(['fictional@example.com'], 'redactor-private-dropped.txt', { type: 'text/plain' }))
    element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
  })
  await scan()
  await page.locator('.match-list input').first().uncheck()
  await apply()
  assert.equal(await page.locator('.file-output-preview').inputValue(), 'fictional@example.com')
  await resetFile()
  for (let i = 0; i < 2; i++) { await fileInput().setInputFiles(join(fixtures, 'sample.txt')); assert.equal(await page.locator('[data-selected-file] h2').getAttribute('title'), 'sample.txt') }
  pass('File drag/drop, same-file reselection and Keep output')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.ok((await page.locator('.redaction-options').evaluate(element => getComputedStyle(element).animationName)) === 'none')
  for (const { code } of supportedLocales.filter(locale => locale.code !== 'en')) {
    await page.locator('header button[aria-label]').click()
    await page.locator(`a[href='/${code}/privacy-tools/sensitive-file-redactor']`).first().click()
    await page.waitForURL(`**/${code}/privacy-tools/sensitive-file-redactor`)
    await page.locator('[role=menu]').waitFor({ state: 'hidden' })
    await page.waitForFunction(name => document.querySelector('h1')?.textContent === name, sensitiveRedactorCopy[code].file.name)
  }
  pass('Language switching retains the route; reduced motion')
  assert.deepEqual(report.privateRequests, [])
  assert.deepEqual(report.externalRequests, [])
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.httpErrors, [])
  pass('No private network/storage/cookie/URL leaks, external requests, XSS, page or console errors')
}
catch (error) {
  report.failure = String(error.message).slice(0, 2000)
  await page.screenshot({ path: join(evidence, 'failure.png'), fullPage: true }).catch(() => {})
  throw error
}
finally {
  try { await closeBrowser(browser) }
  finally { writeFileSync(join(evidence, 'chrome-report.json'), JSON.stringify(report, null, 2) + '\n') }
}
