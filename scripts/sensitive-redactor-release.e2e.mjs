import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { closeBrowser, evidenceDirectory, localOrigin, openTestPage } from './lib/local-e2e.mjs'
import * as XLSX from 'xlsx'
import { prepareFile, scanDocument } from '../app/processing/redaction/file-adapters/index.ts'
import { defaultRedactionOptions } from '../app/processing/redaction/types.ts'
import { readOfficeZip, writeOfficeZip } from '../app/processing/redaction/file-adapters/archive.ts'
import { fixtureDocx } from '../app/processing/redaction/fixtures/builders.ts'
import { sensitiveRedactorCopy } from '../app/i18n/sensitive-redactor.ts'

const origin = localOrigin(process.argv[2])
const evidence = evidenceDirectory('sensitive-redactor-release', process.argv[3])
mkdirSync(join(evidence, 'release-downloads'), { recursive: true })
const { browser, context, page } = await openTestPage(origin, { viewport: { width: 1366, height: 768 }, acceptDownloads: true, serviceWorkers: 'block' })
page.setDefaultTimeout(45000)
const report = { origin, browser: browser.version(), cases: [], performance: [], privateRequests: [], externalDuringSensitive: [], consoleLeaks: [], consoleErrors: [], pageErrors: [], headers: [], screenshots: [] }
const marker = 'phase3-fictional-private'
context.on('request', request => {
  if ((request.url() + (request.postData() ?? '')).includes(marker)) report.privateRequests.push(request.url())
  const url = new URL(request.url())
  if (/^https?:$/.test(url.protocol) && url.origin !== origin && /sensitive-.*-redactor/.test(page.url())) report.externalDuringSensitive.push(url.href)
})
page.on('console', message => {
  if (message.text().includes(marker)) report.consoleLeaks.push(message.type())
  if (message.type() === 'error') report.consoleErrors.push(message.text())
})
page.on('pageerror', error => report.pageErrors.push(error.message))
const ui = sensitiveRedactorCopy.en.ui
const button = name => page.getByRole('button', { name, exact: true })
const state = value => page.locator(`.review-panel[data-state=${value}]`).waitFor()
const pick = async (name, bytes) => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) })
const pass = message => { report.cases.push(message); console.log(`PASS ${message}`) }
async function open(kind) {
  const response = await page.goto(`${origin}/en/privacy-tools/sensitive-${kind}-redactor`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  const headers = response.headers()
  assert.ok(headers['cache-control'].includes('no-transform'))
  assert.equal(headers['referrer-policy'], 'no-referrer')
  assert.equal(headers['x-content-type-options'], 'nosniff')
  report.headers.push({ kind, cacheControl: headers['cache-control'], referrerPolicy: headers['referrer-policy'] })
}
async function scan() {
  await page.locator('form button[type=submit]').click()
  await state('review')
  if (await page.locator('.rebuild-confirmation input').count()) await page.locator('.rebuild-confirmation input').check()
}
async function apply() { await button(ui.apply).click(); await state('completed') }
async function save(label) {
  const [download] = await Promise.all([page.waitForEvent('download'), button(ui.download).click()])
  const path = join(evidence, 'release-downloads', `${label}-${download.suggestedFilename()}`)
  await download.saveAs(path)
  const parsed = await prepareFile(new File([new Uint8Array(readFileSync(path))], download.suggestedFilename()))
  assert.equal(scanDocument(parsed, defaultRedactionOptions()).matches.length, 0)
  return path
}
async function reset() {
  await button(ui.anotherFile).click()
  assert.deepEqual(await page.evaluate(() => ({ workers: globalThis.__phase3.workers.size, urls: globalThis.__phase3.urls.size })), { workers: 0, urls: 0 })
}
async function capture(name, locator) {
  if (locator) await locator.evaluate(element => element.scrollIntoView({ block: 'center' }))
  const path = join(evidence, name)
  await page.screenshot({ path, style: '#nuxt-devtools-container {display:none!important}' })
  report.screenshots.push(path)
}

try {
  // Only the GA script is simulated. All other external requests are failures.
  const ga = /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-[A-Z0-9]+$/i
  const unexpected = []
  context.on('request', request => {
    const url = new URL(request.url())
    if (/^https?:$/.test(url.protocol) && url.origin !== origin && !ga.test(url.href)) unexpected.push(url.origin)
  })
  await context.route(ga, route => route.fulfill({ contentType: 'application/javascript', body: 'globalThis.__phase3ThirdPartyLoaded=true' }))
  await context.addInitScript(() => {
    const state = { workers: new Set(), urls: new Set(), gaps: [], last: performance.now(), monitoring: false }
    globalThis.__phase3 = state
    const NativeWorker = Worker
    globalThis.Worker = class extends NativeWorker {
      constructor(...args) { super(...args); state.workers.add(this) }
      terminate() { state.workers.delete(this); return super.terminate() }
    }
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = blob => { const url = create(blob); state.urls.add(url); return url }
    URL.revokeObjectURL = url => { state.urls.delete(url); revoke(url) }
    setInterval(() => { const now = performance.now(); if (state.monitoring) state.gaps.push(now - state.last); state.last = now }, 50)
  })
  await page.goto(origin + '/en/about', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  const enabled = await page.evaluate(() => /^G-[A-Z0-9]+$/i.test(document.querySelector('#__nuxt').__vue_app__.$nuxt.$config.public.gaMeasurementId.trim()))
  report.analytics = enabled ? 'application request, simulated GA response' : 'GA disabled, explicit third-party script simulation'
  if (!enabled) {
    assert.equal(await page.locator('script[src*=googletagmanager]').count(), 0)
    await page.addScriptTag({ url: 'https://www.googletagmanager.com/gtag/js?id=G-WEBIFYTEST' })
  }
  await page.waitForFunction(() => globalThis.__phase3ThirdPartyLoaded === true)
  // A browser navigation flag exists only in this document. Entering a private
  // editor through Nuxt must replace this document and discard prior scripts.
  await page.evaluate(() => { globalThis.__phase3PreviousDocument = true; void document.querySelector('#__nuxt').__vue_app__.$nuxt.$router.push('/en/privacy-tools/sensitive-text-redactor') })
  await page.waitForURL('**/en/privacy-tools/sensitive-text-redactor')
  await page.waitForFunction(() => document.querySelector('[data-redaction-input]') !== null)
  assert.equal(await page.evaluate(() => globalThis.__phase3PreviousDocument === undefined && globalThis.__phase3ThirdPartyLoaded === undefined), true)
  assert.equal(await page.locator('script[src*=googletagmanager]').count(), 0)
  pass('Entering a sensitive editor creates a fresh document without prior third-party scripts')

  await open('text')
  const longToken = `sk-${'a'.repeat(256)}-fictionalSuffix`
  await page.locator('[data-redaction-input]').fill(`${longToken}\nreader@${'aa.'.repeat(11)}example.com\nAuthorization: Authorization\nJWT eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaWN0aW9uIn0.ZmFrZXNpZ25hdHVyZQ.`)
  await page.waitForFunction(() => document.querySelector('[data-redaction-output]')?.value === '[REDACTED]\n[REDACTED]\nAuthorization: [REDACTED]\nJWT [REDACTED].')
  await page.locator('input[value=custom]').check()
  await page.getByLabel(ui.replacementLabel, { exact: true }).fill('\uffff')
  await state('error')
  assert.equal(await button(ui.copyResult).isDisabled(), true)
  await button(ui.clearAll).click()
  pass('Full credential/domain ranges, correct header offsets and invalid Unicode replacement gating')

  await open('file')
  await pick(`${marker}.txt`, `${marker} fictional@example.com`)
  await scan(); await apply(); await save('valid-before-error')
  await pick('unsupported.exe', 'not a supported file')
  await state('error')
  assert.equal(await button(ui.download).isDisabled(), true)
  assert.equal(await page.locator('.file-output-preview').count(), 0)
  assert.equal(await page.evaluate(() => globalThis.__phase3.workers.size), 0)
  await scan(); await apply()
  pass('Invalid replacement clears old export and Worker, while Retry recovers the previous selection')
  for (let index = 0; index < 5; index++) {
    await save(`repeat-${index}`)
    assert.deepEqual(await page.evaluate(() => ({ workers: globalThis.__phase3.workers.size, urls: globalThis.__phase3.urls.size })), { workers: 1, urls: 1 })
  }
  await page.locator('input[value=custom]').check()
  await page.getByLabel(ui.replacementLabel, { exact: true }).fill('fictional@example.com')
  await button(ui.apply).click(); await state('error')
  assert.equal(await button(ui.download).isDisabled(), true)
  await page.locator('input[value=replace]').check()
  await state('selected')
  await scan(); await apply()
  await reset()
  pass('Repeated exports reuse one Blob URL; failed validation discards its review and rescan recovers')

  // Prepare real large files. No renamed Office fixtures or mocked processors.
  const csv = 'name,value\r\n' + Array.from({ length: 12000 }, (_, i) => `row-${i},${i % 20 === 0 ? 'fictional@example.com' : 'ordinary private review text 012345'}`).join('\r\n')
  const book = XLSX.utils.book_new()
  for (let sheet = 0; sheet < 8; sheet++) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(Array.from({ length: 1000 }, (_, row) => [row, row % 20 === 0 ? 'fictional@example.com' : `ordinary ${row}`])), `Sheet${sheet + 1}`)
  book.Workbook = { Sheets: book.SheetNames.map((name, index) => ({ name, Hidden: index === 7 ? 2 : index === 6 ? 1 : 0 })) }
  const docxParts = Object.fromEntries([...readOfficeZip(fixtureDocx())].map(([name, bytes]) => [name, new TextDecoder().decode(bytes)]))
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
  docxParts['word/document.xml'] = `<w:document xmlns:w="${W}"><w:body>${Array.from({ length: 2000 }, (_, i) => `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${i % 10 === 0 ? 'fictional@' : 'ordinary paragraph '}</w:t></w:r><w:r><w:t>${i % 10 === 0 ? 'example.com' : String(i)}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`
  const workloads = [
    ['large-csv.csv', Buffer.from(csv)],
    ['multi-sheet.xlsx', new Uint8Array(XLSX.write(book, { type: 'array', bookType: 'xlsx', compression: false, bookSST: true }))],
    ['complex.docx', writeOfficeZip(docxParts)],
  ]
  for (const [name, bytes] of workloads) {
    await pick(`${marker}-${name}`, bytes)
    await page.evaluate(() => { globalThis.__phase3.gaps = []; globalThis.__phase3.last = performance.now(); globalThis.__phase3.monitoring = true })
    const started = Date.now()
    await scan()
    const reviewMilliseconds = Date.now() - started
    await apply()
    const processingMilliseconds = Date.now() - started
    const gaps = await page.evaluate(() => { globalThis.__phase3.monitoring = false; return globalThis.__phase3.gaps })
    assert.ok(gaps.length > 0)
    assert.ok(Math.max(...gaps) < 2000, `Main thread stalled for ${name}`)
    const path = await save(name)
    report.performance.push({ name, inputBytes: bytes.length, reviewMilliseconds, processingMilliseconds, mainThreadMaxIntervalGap: Math.round(Math.max(...gaps)), path })
    await reset()
  }
  pass('Large CSV, 8-sheet XLSX including hidden/very-hidden sheets, and 2,000-paragraph DOCX export/reopen without main-thread stall')

  await pick('cancel.txt', 'ordinary text '.repeat(130000))
  // Hold only the first worker script while Playwright waits for the Cancel
  // button to settle. A fast scan can otherwise finish before the click.
  const workerEntry = url => url.origin === origin && /\/redaction\.worker(?:-[\w-]+\.js|\.ts)$/.test(url.pathname)
  const resume = Promise.withResolvers()
  await context.route(workerEntry, async route => {
    await resume.promise
    await route.continue()
  }, { times: 1 })
  try {
    await Promise.all([
      page.waitForRequest(request => workerEntry(new URL(request.url()))),
      page.locator('form button[type=submit]').click(),
    ])
    await state('scanning')
    assert.equal(await page.evaluate(() => globalThis.__phase3.workers.size), 1)
    await page.locator('.scan-actions button[type=button]').click()
    await state('error')
    assert.equal(await page.evaluate(() => globalThis.__phase3.workers.size), 0)
  }
  finally { resume.resolve() }
  await page.locator('form button[type=submit]').click()
  await state('review'); await apply(); await reset()
  pass('Immediate cancel/rescan completes without a stale cleanup terminating the new Worker')

  for (const code of ['en', 'zh-cn', 'zh-tw', 'ja', 'es']) {
    await page.goto(`${origin}/${code}/privacy-tools/sensitive-file-redactor`, { waitUntil: 'networkidle' })
    await page.setViewportSize({ width: 320, height: 740 })
    await page.locator('.redaction-limits summary').click()
    assert.ok((await page.locator('.redaction-limits').innerText()).includes(sensitiveRedactorCopy[code].ui.limitsTitle))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await open('file')
  await pick('office-review.docx', fixtureDocx())
  await page.locator('form button[type=submit]').click(); await state('review')
  assert.equal(await button(ui.apply).isDisabled(), true)
  await capture('office-review-confirmation-1366.png', page.locator('.rebuild-confirmation'))
  await page.locator('.rebuild-confirmation input').check(); await apply()
  await page.setViewportSize({ width: 390, height: 844 })
  await capture('office-download-390.png', button(ui.download))
  assert.equal(await button(ui.download).evaluate(element => { const r = element.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return hit === element || element.contains(hit) }), true)
  await reset()
  pass('Five-language expanded limits fit 320px; Office confirmation and mobile download stay operable around Dock')

  assert.deepEqual(report.privateRequests, [])
  report.unexpectedExternal = unexpected
  assert.deepEqual(unexpected, [])
  assert.deepEqual(report.externalDuringSensitive, [])
  assert.deepEqual(report.consoleLeaks, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.pageErrors, [])
  assert.equal(await page.evaluate(value => [...Object.values(localStorage), ...Object.values(sessionStorage), document.cookie, location.href].join(' ').includes(value), marker), false)
  pass('No private network, log, storage, cookie or URL leaks during release workflows')
}
catch (error) {
  report.failure = String(error.message).slice(0, 2000)
  await capture('release-failure.png').catch(() => {})
  throw error
}
finally {
  try { await closeBrowser(browser) }
  finally { writeFileSync(join(evidence, 'release-chrome-report.json'), JSON.stringify(report, null, 2) + '\n') }
}
