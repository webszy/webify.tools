import assert from 'node:assert/strict'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { closeBrowser, evidenceDirectory, localOrigin, openTestPage } from './lib/local-e2e.mjs'
import { prepareFile, scanDocument } from '../app/processing/redaction/file-adapters/index.ts'
import { defaultRedactionOptions } from '../app/processing/redaction/types.ts'

const origin = localOrigin(process.argv[2])
const evidence = evidenceDirectory('sensitive-redactor-offline', process.argv[3])
const startingTool = process.argv[4] === 'text' ? 'text' : 'file'
const disableHttpCache = process.argv.includes('--no-http-cache')
mkdirSync(join(evidence, 'offline-downloads'), { recursive: true })
const { browser, context, page } = await openTestPage(origin, { acceptDownloads: true })
page.setDefaultTimeout(45000)
const report = { origin, disableHttpCache, checks: [], errors: [], consoleErrors: [], externalRequests: [], failedRequests: [], cacheUrls: [], downloads: [], workerLoads: [] }
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })
page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), reason: request.failure()?.errorText }))
context.on('request', request => { const url = new URL(request.url()); if (/^https?:$/.test(url.protocol) && url.origin !== origin) report.externalRequests.push(url.href) })
try {
  await page.goto(`${origin}/en/privacy-tools/sensitive-${startingTool}-redactor`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  const initial = await page.evaluate(() => performance.getEntriesByType('resource').map(entry => entry.name))
  await page.evaluate(async () => { await caches.open('webify-sensitive-redactor-obsolete-build') })
  await page.getByRole('button', { name: 'Prepare offline use', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.offline-preparation p') !== null)
  assert.ok((await page.locator('.offline-preparation').innerText()).includes('Application resources are cached.'), await page.locator('.offline-preparation').innerText())
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  assert.equal(await page.evaluate(async () => (await caches.keys()).includes('webify-sensitive-redactor-obsolete-build')), false)
  report.cacheUrls = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async key => (await (await caches.open(key)).keys()).map(request => request.url)))).flat())
  assert.ok(report.cacheUrls.length > 5)
  assert.ok(report.cacheUrls.every(value => { const u = new URL(value); return u.origin === origin && (u.pathname.startsWith('/_nuxt/') || /\/privacy-tools\/sensitive-(?:text|file)-redactor$/.test(u.pathname) || u.pathname === '/favicon.webp') }))
  assert.ok(!report.cacheUrls.some(url => /fictional|redactor-private|api\//.test(url)))
  report.checks.push('Explicit cache contains only static local assets and empty public tool pages')
  if (disableHttpCache) {
    const session = await context.newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.setCacheDisabled', { cacheDisabled: true })
  }
  await context.setOffline(true)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  if (startingTool === 'text') {
    await page.goto(`${origin}/en/privacy-tools/sensitive-file-redactor`, { waitUntil: 'networkidle' })
    await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  }
  await page.locator('.offline-preparation p').filter({ hasText: 'Application resources are cached.' }).waitFor()
  // Start observing after hydration to exclude the page's preload.
  page.on('response', response => {
    if (/\/redaction\.worker-[\w-]+\.js$/.test(response.url())) report.workerLoads.push({ sw: response.fromServiceWorker(), status: response.status() })
  })
  for (const format of ['txt', 'md', 'log', 'json', 'csv', 'docx', 'xlsx', 'xls', 'doc']) {
    await page.locator('input[type=file]').setInputFiles(resolve(`app/processing/redaction/fixtures/sample.${format}`))
    await page.getByRole('button', { name: 'Scan for Sensitive Data', exact: true }).click()
    await page.locator('.review-panel[data-state=review]').waitFor()
    if (format === 'txt' && disableHttpCache) assert.ok(report.workerLoads.some(load => load.sw && load.status === 200))
    const checkbox = page.locator('.rebuild-confirmation input')
    if (await checkbox.count()) await checkbox.check()
    await page.getByRole('button', { name: 'Apply Redactions', exact: true }).click()
    await page.locator('.review-panel[data-state=completed]').waitFor()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download Redacted File', exact: true }).click()])
    // DOC is rebuilt as DOCX, so both inputs can produce the same suggested filename.
    const path = join(evidence, 'offline-downloads', format + '-' + download.suggestedFilename())
    await download.saveAs(path)
    const bytes = new Uint8Array(readFileSync(path))
    const parsed = await prepareFile(new File([bytes], download.suggestedFilename()))
    assert.equal(scanDocument(parsed, defaultRedactionOptions()).matches.length, 0, format)
    report.downloads.push({ format, name: download.suggestedFilename(), bytes: bytes.length })
    await page.getByRole('button', { name: 'Process Another File', exact: true }).click()
  }
  report.checks.push('Offline page reload and all nine format scan/review/apply/download workflows')
  await page.goto(`${origin}/en/privacy-tools/sensitive-text-redactor`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  await page.locator('[data-redaction-input]').fill('fictional@example.com')
  await page.waitForFunction(() => document.querySelector('[data-redaction-output]')?.value === '[REDACTED]')
  const long = 'ordinary text '.repeat(5000) + 'fictional@example.com'
  await page.locator('[data-redaction-input]').evaluate((element, text) => { element.value = text; element.dispatchEvent(new Event('input', { bubbles: true })) }, long)
  await page.waitForFunction(() => {
    const result = document.querySelector('[data-redaction-output]')?.value
    return result?.length > 65000 && result.endsWith('[REDACTED]')
  })
  report.checks.push('Offline text page navigation and large-text Worker redaction')
  report.initialResources = initial
  assert.deepEqual(report.externalRequests, [])
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.failedRequests, [])
  assert.equal(await page.evaluate(async () => {
    for (const key of await caches.keys()) {
      const cache = await caches.open(key)
      for (const request of await cache.keys()) {
        if (request.url.includes('/privacy-tools/')) {
          if ((await (await cache.match(request)).text()).includes('fictional@example.com')) return false
        }
      }
    }
    return true
  }), true, 'Cached public pages never contain the private input')
  report.startingTool = startingTool
  console.log('PASS offline cache, page reload, all 9 file formats, text and long-text Worker, no external requests')
}
catch (error) {
  report.failure = String(error.message)
  await page.screenshot({ path: join(evidence, 'offline-failure.png'), fullPage: true }).catch(() => {})
  throw error
}
finally {
  try { await closeBrowser(browser) }
  finally { writeFileSync(join(evidence, 'offline-report.json'), JSON.stringify(report, null, 2) + '\n') }
}
