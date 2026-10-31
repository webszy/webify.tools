import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { sensitiveRedactorCopy } from '../app/i18n/sensitive-redactor.ts'
import { decodeText } from '../app/processing/redaction/file-adapters/encoding.ts'

const origin = process.argv[2] ?? 'http://localhost:3001'
const evidence = process.argv[3] ?? 'docs/audits/sensitive-redactors-review-2026-10-31'
mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] })
const page = await context.newPage()
page.setDefaultTimeout(20000)
const report = { origin, browser: browser.version(), cases: [], pageErrors: [], consoleErrors: [], privateRequests: [], externalRequests: [], screenshots: [] }
const marker = 'redactor-interaction-fictional-private'
page.on('pageerror', error => report.pageErrors.push(error.message))
page.on('console', message => { if (message.type() === 'error' || /\[i18n\]|Hydration.*mismatch/.test(message.text())) report.consoleErrors.push(message.text()) })
context.on('request', request => {
  if ((request.url() + (request.postData() ?? '')).includes(marker)) report.privateRequests.push(request.url())
  const url = new URL(request.url())
  if (/^https?:$/.test(url.protocol) && url.origin !== origin) report.externalRequests.push(url.href)
})
const pass = message => { report.cases.push(message); console.log(`PASS ${message}`) }
const ui = sensitiveRedactorCopy.en.ui
const button = name => page.getByRole('button', { name, exact: true })
const input = page.locator('[data-redaction-input]')
const output = page.locator('[data-redaction-output]')
async function open(kind, code = 'en') {
  await page.goto(`${origin}/${code}/privacy-tools/sensitive-${kind}-redactor`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}
async function waitOutput(value) { await page.waitForFunction(expected => document.querySelector('[data-redaction-output]')?.value === expected, value) }
async function screenshot(name, locator) {
  if (locator) await locator.evaluate(element => element.scrollIntoView({ block: 'center' }))
  const path = join(evidence, name)
  await page.screenshot({ path, style: '#nuxt-devtools-container {display:none!important}' })
  report.screenshots.push(path)
}

try {
  await open('text')
  await input.fill(Array.from({ length: 101 }, (_, index) => `user${index}@example.com`).join('\n'))
  await output.waitFor()
  assert.equal(await page.locator('.match-list li').count(), 50)
  await button(ui.next).click()
  await page.locator('.match-list input').first().uncheck()
  await page.waitForFunction(() => document.querySelector('[data-redaction-output]')?.value.includes('user50@example.com'))
  await button(ui.next).click()
  assert.equal(await page.locator('.match-list li').count(), 1)
  assert.equal(await button(ui.next).isDisabled(), true)
  await button(ui.previous).click()
  assert.equal(await page.locator('.match-list input').first().isChecked(), false)
  await button(ui.selectAll).click()
  await waitOutput(Array.from({ length: 101 }, () => '[REDACTED]').join('\n'))
  pass('Pagination preserves a Keep decision on the second page; Select All covers all 101 matches')
  await button(ui.copyResult).click()
  await page.getByRole('button', { name: ui.copied, exact: true }).first().waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await output.inputValue())
  pass('An unchanged result is written to the real clipboard and receives Copied feedback')

  await button(ui.clearAll).click()
  for (const checkbox of await page.locator('.redaction-options input[type=checkbox]').all()) await checkbox.uncheck()
  await input.fill('😀 private phrase')
  await page.locator('.review-panel[data-state=error]').waitFor()
  await input.evaluate(element => { element.focus(); element.setSelectionRange(3, 17); element.dispatchEvent(new Event('select', { bubbles: true })) })
  await button(ui.manual).click()
  await waitOutput('😀 [REDACTED]')
  await input.fill('different ordinary text')
  await page.locator('.review-panel[data-state=error]').waitFor()
  assert.equal(await output.count(), 0)
  pass('Manual-only redaction works with all detectors disabled; changing input invalidates the range')

  await button(ui.clearAll).click()
  await input.fill('fictional@example.com')
  await waitOutput('[REDACTED]')
  await page.locator('input[value=custom]').check()
  const replacement = `$& <img src=x onerror="globalThis.__redactorInjected=true"> ${marker}`
  await page.getByLabel(ui.replacementLabel, { exact: true }).fill(replacement)
  await waitOutput(replacement)
  assert.equal(await page.locator('.text-workspace img').count(), 0)
  assert.equal(await page.evaluate(() => globalThis.__redactorInjected), undefined)
  pass('Custom replacement preserves literal dollar syntax and renders HTML as text')

  await open('file')
  const payload = `<img src=x onerror="globalThis.__redactorInjected=true"> ${marker}\r\nfictional@example.com`
  const bytes = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(payload, 'utf16le')])
  await page.locator('input[type=file]').setInputFiles({ name: `${marker}.txt`, mimeType: 'text/plain', buffer: bytes })
  await page.locator('form button[type=submit]').click()
  await page.locator('.review-panel[data-state=review]').waitFor()
  await button(ui.apply).click()
  await page.locator('.review-panel[data-state=completed]').waitFor()
  const [download] = await Promise.all([page.waitForEvent('download'), button(ui.download).click()])
  const downloadPath = join(evidence, download.suggestedFilename())
  await download.saveAs(downloadPath)
  assert.deepEqual(decodeText(new Uint8Array(readFileSync(downloadPath))), { encoding: 'utf-16le', bom: true, text: payload.replace('fictional@example.com', '[REDACTED]') })
  assert.equal(await page.locator('.file-workspace img').count(), 0)
  assert.equal(await page.evaluate(() => globalThis.__redactorInjected), undefined)
  pass('Real download preserves UTF-16LE BOM and CRLF; file HTML payload stays inert in preview')

  for (const { code } of supportedLocales) {
    await open('text', code)
    await input.fill('fictional@example.com')
    await waitOutput('[REDACTED]')
    await page.locator('input[value=custom]').check()
    await page.getByLabel(sensitiveRedactorCopy[code].ui.replacementLabel, { exact: true }).fill('\uffff')
    await page.locator('.review-panel[data-state=error]').waitFor()
    assert.ok((await page.locator('[role=alert]').innerText()).includes(sensitiveRedactorCopy[code].ui.errors.invalidOptions))
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      const retry = page.locator('[role=alert] button')
      await retry.evaluate(element => element.scrollIntoView({ block: 'center' }))
      assert.equal(await retry.evaluate(element => { const r = element.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return hit === element || element.contains(hit) }), true)
    }
    if (code === 'zh-cn') await screenshot('zh-cn-text-error-320.png', page.locator('[role=alert]'))
  }
  pass('Text error translations and Retry stay visible and operable in all five languages at 1440/768/390/320px')

  await page.setViewportSize({ width: 1440, height: 1000 })
  for (const outcome of ['resolve', 'reject']) {
    await open('text')
    await input.fill('fictional@example.com')
    await waitOutput('[REDACTED]')
    await page.evaluate(result => {
      navigator.clipboard.writeText = value => new Promise((resolve, reject) => {
        globalThis.__finishRedactorCopy = () => {
          globalThis.__redactorCopiedValue = value
          if (result === 'resolve') resolve()
          else reject(new Error('Clipboard permission denied'))
        }
      })
    }, outcome)
    await button(ui.copyResult).click()
    await page.waitForFunction(() => typeof globalThis.__finishRedactorCopy === 'function')
    await page.locator('.match-list input').first().uncheck()
    await waitOutput('fictional@example.com')
    await page.evaluate(async () => { globalThis.__finishRedactorCopy(); await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))) })
    assert.equal(await page.evaluate(() => globalThis.__redactorCopiedValue), '[REDACTED]')
    assert.equal(await page.getByRole('button', { name: ui.copied, exact: true }).count(), 0, 'An old clipboard completion must not label a changed output as Copied')
    assert.equal(await page.locator('.review-panel').getAttribute('data-state'), 'review', 'An old clipboard error must not replace the new review')
  }
  pass('Pending clipboard success and failure cannot mark changed output as Copied or replace its review')

  assert.deepEqual(report.privateRequests, [])
  assert.deepEqual(report.externalRequests, [])
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.consoleErrors, [])
}
catch (error) {
  report.failure = String(error.message)
  await screenshot('interaction-failure.png').catch(() => {})
  throw error
}
finally {
  writeFileSync(join(evidence, 'interaction-chrome-report.json'), JSON.stringify(report, null, 2) + '\n')
  await context.close()
  await browser.close()
  console.log('Chrome interaction audit finished')
}
