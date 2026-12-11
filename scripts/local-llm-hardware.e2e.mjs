import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { localLlmHardwareCopy } from '../app/i18n/local-llm-hardware.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-local-llm-hardware')
const slug = 'local-llm-hardware-calculator'
const widths = [1440, 768, 390, 320]
const privateMarker = 'WEBIFY_LLM_PRIVATE_CANARY'
const routePath = code => `/${code}/${slug}`
const llamaName = 'Llama 3.1 8B Instruct'
const llamaId = 'llama-3.1-8b-Q4_K_M'
const report = { origin, browser: '', ssr: [], layouts: [], storyLayouts: [], screenshots: [], passed: [], requests: [], errors: [] }

await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', timeout: 30_000 })
report.browser = `Google Chrome ${browser.version()}`
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' })
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin })

let onTool = true
await context.route('**/*', route => {
  const request = route.request()
  const url = new URL(request.url())
  if (!['http:', 'https:'].includes(url.protocol)) return route.continue()
  if (url.origin !== origin) return route.fulfill({ contentType: 'application/javascript', body: '' })
  if (!onTool && url.pathname === '/api/tool-stats') return route.fulfill({ json: {} })
  return route.continue()
})
const page = await context.newPage()
page.setDefaultTimeout(10_000)
page.on('request', request => {
  if (!onTool || !/^https?:/.test(request.url())) return
  const url = new URL(request.url())
  if (url.origin !== origin || url.pathname.startsWith('/api/') || request.method() !== 'GET'
    || `${request.url()}${request.postData()}`.includes(privateMarker)) {
    report.requests.push({ method: request.method(), url: request.url() })
  }
})
page.on('pageerror', error => report.errors.push(error.message))
page.on('console', message => {
  if (message.type() === 'error' || /\[i18n\]|hydration.*mismatch/i.test(message.text())) report.errors.push(message.text())
})
page.on('response', response => {
  if (onTool && response.status() >= 400) report.errors.push(`HTTP ${response.status()} ${response.url()}`)
})

const en = localLlmHardwareCopy.en.ui
const modelRows = () => page.locator('[data-model-row]')
const modelRow = id => page.locator(`[data-model-row="${id}"]`)
const field = label => page.getByLabel(label, { exact: true })
const tab = label => page.getByRole('tab', { name: label, exact: true })
const cell = (row, key) => modelRow(row).locator(`[data-column="${key}"] > span:last-child`)
const metric = (container, key) => container.locator(`[data-memory="${key}"]`)
const workbench = () => page.locator('.llm-workbench:visible')

async function selected(label, value) {
  assert.equal(await page.getByRole('combobox', { name: label, exact: true }).locator('[data-slot="value"]').textContent(), value)
}

async function choose(label, option) {
  await page.getByRole('combobox', { name: label, exact: true }).click()
  const listbox = page.getByRole('listbox')
  await listbox.waitFor()
  const bounds = await listbox.boundingBox()
  assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= page.viewportSize().width + 1, `${label} menu is inside the viewport`)
  await listbox.getByRole('option', { name: option, exact: true }).click()
  await listbox.waitFor({ state: 'hidden' })
  await selected(label, option)
}

async function hydrate() {
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}

async function open(pathname) {
  const response = await page.goto(new URL(pathname, origin).href)
  assert.equal(response.status(), 200, pathname)
  await hydrate()
}

async function verifySsr({ code, htmlLang, ogLocale }) {
  const copy = localLlmHardwareCopy[code]
  const response = await fetch(new URL(routePath(code), origin), { redirect: 'manual', signal: AbortSignal.timeout(30_000) })
  assert.equal(response.status, 200)
  const dom = new JSDOM(await response.text())
  try {
    const { document } = dom.window
    assert.equal(document.documentElement.lang, htmlLang)
    assert.equal(document.title, copy.seoTitle)
    assert.equal(document.querySelector('meta[name="description"]').content, copy.seoDescription)
    assert.equal(document.querySelector('meta[property="og:locale"]').content, ogLocale)
    assert.equal(document.querySelector('meta[name="robots"]').content, 'index, follow')
    assert.deepEqual([...document.querySelectorAll('main h1')].map(node => node.textContent), [copy.name])
    const canonical = new URL(document.querySelector('link[rel="canonical"]').href)
    assert.equal(canonical.pathname, routePath(code))
    assert.equal(document.querySelector(`link[rel="alternate"][hreflang="${htmlLang}"]`).href, canonical.href)
    assert.equal(document.querySelectorAll('link[rel="alternate"][hreflang]').length, 6)
    const structured = [...document.querySelectorAll('script[type="application/ld+json"]')].map(script => JSON.parse(script.textContent))
    const application = structured.find(node => node['@type'] === 'WebApplication')
    const faq = structured.find(node => node['@type'] === 'FAQPage')
    assert.equal(application.name, copy.name)
    assert.equal(application.description, copy.description)
    assert.equal(application.url, canonical.href)
    assert.equal(faq.inLanguage, htmlLang)
    assert.deepEqual(faq.mainEntity.map(item => [item.name, item.acceptedAnswer.text]), Object.values(copy.content.faq).map(item => [item.question, item.answer]))
    const displayedFacts = Object.entries(copy.facts).filter(([key]) => key !== 'how').map(([, value]) => value)
    assert.equal(document.querySelector('[data-tool-fact="how"]'), null, 'The detailed guide supplies the steps')
    for (const value of [...displayedFacts, ...Object.values(copy.content.sections).flatMap(item => [item.title, item.body])]) {
      assert.ok(document.querySelector('main').textContent.includes(value), `${code} SSR content`)
    }
    const story = document.querySelector('main .tool-story')
    assert.ok(story, `${code} story in the initial HTML`)
    assert.equal(document.querySelectorAll('main .tool-story').length, 1)
    assert.equal(story.querySelector('.tool-story-brand').textContent.trim(), 'ONE TOOL, ONE STORY')
    const heading = story.querySelector('h2')
    assert.equal(document.getElementById(story.getAttribute('aria-labelledby')), heading)
    if (code === 'en') assert.equal(heading.textContent, 'Why we built this tool')
    assert.deepEqual([...story.querySelectorAll('.tool-story-body p')].map(p => p.textContent), copy.story.paragraphs)
    assert.equal(story.querySelector('footer'), null)
    const following = dom.window.Node.DOCUMENT_POSITION_FOLLOWING
    assert.ok(document.querySelector('.llm-workbench').compareDocumentPosition(story) & following)
    assert.ok(story.compareDocumentPosition(document.getElementById('llm-guide-title')) & following)
    assert.equal(document.querySelector('[data-model-row]'), null, 'calculations start in the browser')
    report.ssr.push({ code, canonical: canonical.href, faq: faq.mainEntity.length })
  }
  finally {
    dom.window.close()
  }
}

async function screenshot(name) {
  const path = join(evidence, `${name}.png`)
  await page.screenshot({ path, animations: 'disabled' })
  report.screenshots.push(path)
}

async function checkStoryLayout(code, width) {
  const story = page.locator('main .tool-story')
  const colors = []
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    const layout = await story.evaluate((element) => {
      const rect = element.getBoundingClientRect()
      const readable = [...element.querySelectorAll('.tool-story-brand, h2, p')].every((part) => {
        part.scrollIntoView({ block: 'center', behavior: 'instant' })
        const box = part.getBoundingClientRect()
        return part.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))
      })
      return {
        left: rect.left, right: rect.right, storyWidth: rect.width,
        overflow: element.scrollWidth - element.clientWidth, readable,
        background: getComputedStyle(element).backgroundColor,
        text: getComputedStyle(element.querySelector('p')).color,
      }
    })
    assert.ok(layout.left >= -1 && layout.right <= width + 1 && layout.overflow <= 1, `${code}/${width}/${colorScheme} story bounds`)
    assert.ok(layout.readable, `${code}/${width}/${colorScheme} story can be read past the fixed navigation`)
    colors.push(layout)
    report.storyLayouts.push({ code, width, colorScheme, ...layout })
    const path = join(evidence, `${code}-${width}-story-${colorScheme}.png`)
    await story.screenshot({ path, animations: 'disabled', style: '.tools-layout > header, .dockbar, #nuxt-devtools-container { visibility: hidden !important; }' })
    report.screenshots.push(path)
  }
  assert.notEqual(colors[0].background, colors[1].background, 'Story surface follows the color scheme')
  assert.notEqual(colors[0].text, colors[1].text, 'Story paragraphs follow the color scheme')
  await page.emulateMedia({ colorScheme: 'light' })
}

async function checkLayout(code, width, mode) {
  const layout = await workbench().evaluate(async (element) => {
    await document.fonts.ready
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const rect = element.getBoundingClientRect()
    const inputs = element.querySelector('.llm-inputs').getBoundingClientRect()
    const output = element.querySelector('.llm-output').getBoundingClientRect()
    const buttons = [...element.querySelectorAll('button:not([hidden])')].filter(node => node.getClientRects().length)
    return {
      documentOverflow: document.documentElement.scrollWidth - innerWidth,
      workbenchOverflow: element.scrollWidth - element.clientWidth,
      outOfBounds: buttons.filter(node => node.getBoundingClientRect().right > rect.right + 1 || node.getBoundingClientRect().left < rect.left - 1).map(node => node.textContent.trim()),
      clippedLabels: [...element.querySelectorAll('button [data-slot="value"]')].filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent.trim()),
      columns: output.left >= inputs.right && Math.abs(output.top - inputs.top) < 2 ? 2 : 1,
    }
  })
  assert.ok(layout.documentOverflow <= 1 && layout.workbenchOverflow <= 1, `${code}/${width}/${mode} viewport overflow: ${JSON.stringify(layout)}`)
  assert.deepEqual(layout.outOfBounds, [], `${code}/${width}/${mode} buttons`)
  assert.deepEqual(layout.clippedLabels, [], `${code}/${width}/${mode} select labels`)
  assert.equal(layout.columns, width === 1440 ? 2 : 1)
  report.layouts.push({ code, width, mode, ...layout })
}

try {
  await open(routePath('en'))
  await modelRow(llamaId).waitFor()
  assert.equal(await tab(en.hardwareMode).getAttribute('aria-selected'), 'true')
  await selected(en.context, '8K')
  await selected(en.cache, 'F16')
  assert.equal(await page.getByRole('slider', { name: en.overhead }).inputValue(), '15')
  assert.equal(await modelRows().count(), 17)
  assert.equal(await modelRow(llamaId).getAttribute('data-fit'), 'fits')
  assert.equal(await cell(llamaId, 'total').textContent(), '6.42 GiB')
  assert.equal(await cell(llamaId, 'cacheMemory').textContent(), '1.00 GiB')
  assert.equal(await modelRow('llama-3.1-8b-Q6_K').getAttribute('data-fit'), 'tight')
  report.passed.push('8 GiB defaults and independently verified Llama reference')

  const vram = field(en.vram)
  for (const [capacity, name, format] of [
    [12, 'Qwen2.5 14B Instruct', 'Q4_K_M'],
    [16, 'Qwen2.5 14B Instruct', 'Q6_K'],
    [24, 'Qwen2.5 32B Instruct', 'Q4_K_M'],
    [32, 'Qwen2.5 32B Instruct', 'Q6_K'],
  ]) {
    await vram.fill(String(capacity))
    const summary = page.locator('[data-summary="largest"]')
    assert.equal(await summary.locator('strong').textContent(), name)
    assert.ok((await summary.textContent()).includes(format))
  }
  await vram.fill('8')
  await choose(en.fitFilter, en.allStatuses)
  assert.equal(await modelRows().count(), 35)
  await choose(en.context, '32K')
  assert.equal(await modelRow(llamaId).getAttribute('data-fit'), 'too-large')
  assert.equal(await cell(llamaId, 'total').textContent(), '9.87 GiB')
  assert.equal(await cell(llamaId, 'cacheMemory').textContent(), '4.00 GiB')
  assert.equal(await modelRow('qwen2.5-1.5b-Q4_K_M').getAttribute('data-fit'), 'insufficient')
  await choose(en.context, '8K')
  await choose(en.fitFilter, en.compatible)
  await choose(en.sort, en.sortLabels.precision)
  assert.equal(await cell(await modelRows().first().getAttribute('data-model-row'), 'quantization').textContent(), 'F16')
  await choose(en.sort, en.sortLabels.memory)
  assert.equal(await modelRows().first().getAttribute('data-model-row'), 'qwen2.5-1.5b-Q4_K_M')
  await choose(en.sort, en.sortLabels.largest)
  await page.locator('[data-summary="largest"]').click()
  assert.equal(await page.locator('.llm-row-name:focus').textContent(), llamaName)
  assert.equal(await page.locator('.llm-details-row').count(), 1)
  report.passed.push('VRAM capacity boundaries, context limits, sorting and summary navigation')

  await field(en.search).fill(privateMarker)
  await page.getByText(en.empty, { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: en.copy, exact: true }).count(), 0)
  await field(en.search).fill('Llama 3.1 8B')
  await choose(en.quantizationFilter, 'Q4_K_M')
  assert.equal(await modelRows().count(), 1)
  const copyButton = page.getByRole('button', { name: en.copy, exact: true })
  await copyButton.click()
  await page.getByText(en.copied, { exact: true }).waitFor()
  const tsv = await page.evaluate(() => navigator.clipboard.readText())
  const lines = tsv.split('\n').map(line => line.split('\t'))
  assert.deepEqual(lines, [
    ['Model', 'Parameters', 'Quantization', 'Weights', 'KV cache', 'Total', 'Remaining', 'Fit status'],
    [llamaName, '8.03B', 'Q4_K_M', '4.58 GiB', '1.00 GiB', '6.42 GiB', '1.58 GiB', en.status.fits],
  ])
  await page.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: () => Promise.reject(new Error('Test denial')) })
  })
  await copyButton.click()
  await page.getByRole('alert').filter({ hasText: en.copyError }).waitFor()
  await page.evaluate(() => { delete navigator.clipboard.writeText })
  report.passed.push('Search, quantization filter, empty results, copy TSV and clipboard recovery')

  await modelRow(llamaId).getByRole('button', { name: llamaName, exact: true }).click()
  const detail = page.locator('.llm-details-row')
  assert.equal(await metric(detail, 'overheadMemory').textContent(), '0.84 GiB')
  assert.match(await detail.getByRole('link', { name: en.ggufSource, exact: true }).getAttribute('href'), /bf5b95e96dac0462e2a09145ec66cae9a3f12067$/)
  await detail.getByRole('button', { name: en.view, exact: true }).click()
  assert.equal(await tab(en.modelMode).getAttribute('aria-selected'), 'true')
  await selected(en.preset, llamaName)
  await selected(en.quantization, 'Q4_K_M')
  await selected(en.context, '8K')
  assert.equal(await vram.inputValue(), '8')
  assert.equal(await page.locator('[data-estimate-fit]').getAttribute('data-estimate-fit'), 'fits')
  const estimate = page.getByRole('region', { name: en.estimate, exact: true })
  assert.equal(await metric(estimate, 'total').textContent(), '6.42 GiB')
  assert.equal(await modelRows().count(), 5)
  assert.deepEqual(await page.locator('[data-column="total"] > span:last-child').allTextContents(), ['6.42 GiB', '7.29 GiB', '8.21 GiB', '10.30 GiB', '18.35 GiB'])
  await field(en.override).fill('7')
  assert.equal(await metric(estimate, 'weight').textContent(), '7.00 GiB')
  assert.equal(await page.locator('[data-estimate-fit]').getAttribute('data-estimate-fit'), 'tight')
  await field(en.override).fill('bad input')
  assert.equal(await page.locator('[data-estimate-fit]').getAttribute('data-estimate-fit'), 'insufficient')
  await field(en.override).fill('')
  assert.equal(await metric(estimate, 'total').textContent(), '6.42 GiB')
  await tab(en.hardwareMode).click()
  assert.equal(await field(en.search).inputValue(), 'Llama 3.1 8B')
  await selected(en.quantizationFilter, 'Q4_K_M')
  report.passed.push('View calculation handoff, exact result equality, override and mode state retention')

  await choose(en.hardware, en.unified)
  await field(en.unifiedTotal).fill('16')
  await field(en.unifiedReserved).fill('10')
  assert.equal(await page.locator('[data-available]').textContent(), '6.00 GiB')
  assert.equal(await modelRow(llamaId).getAttribute('data-fit'), 'tight')
  await field(en.unifiedReserved).fill('17')
  await page.getByText(en.errors.reserve, { exact: true }).waitFor()
  await page.getByText(en.invalidSettings, { exact: true }).waitFor()
  await choose(en.hardware, en.cpu)
  await field(en.ram).fill('6')
  assert.equal(await page.locator('[data-available]').textContent(), '6.00 GiB')
  assert.equal(await modelRow(llamaId).getAttribute('data-fit'), 'tight')
  await choose(en.hardware, en.gpu)
  await field(en.systemRam).fill('1024')
  assert.equal(await page.locator('[data-available]').textContent(), '8.00 GiB')
  assert.equal(await cell(llamaId, 'total').textContent(), '6.42 GiB')
  await choose(en.cache, en.advanced)
  await choose(en.keyPrecision, 'Q8_0')
  await choose(en.valuePrecision, 'Q4_0')
  assert.equal(await cell(llamaId, 'cacheMemory').textContent(), '0.41 GiB')
  const slider = page.getByRole('slider', { name: en.overhead })
  await slider.press('Home')
  assert.equal(await slider.inputValue(), '0')
  assert.equal(await cell(llamaId, 'total').textContent(), '4.99 GiB')
  await tab(en.modelMode).click()
  await selected(en.keyPrecision, 'Q8_0')
  await selected(en.valuePrecision, 'Q4_0')
  await choose(en.preset, en.custom)
  await field(en.parametersInput).fill('8')
  assert.equal(await page.locator('[data-estimate-fit]').getAttribute('data-estimate-fit'), 'insufficient')
  await choose(en.attention, en.full)
  for (const [label, value] of [[en.layers, '32'], [en.kvHeads, '8'], [en.keyDimension, '127'], [en.valueDimension, '128']]) await field(label).fill(value)
  await page.getByText(en.errors.cacheBlock, { exact: true }).waitFor()
  await field(en.keyDimension).fill('128')
  assert.equal(await metric(estimate, 'cacheMemory').textContent(), '0.41 GiB')
  assert.equal(await page.locator('[data-estimate-fit]').getAttribute('data-estimate-fit'), 'fits')
  assert.match(await estimate.getByRole('link', { name: /^Estimated from/ }).getAttribute('href'), /bartowski/)
  await choose(en.context, en.custom)
  await field(en.customContext).fill('0')
  assert.equal(await page.locator('[data-estimate-fit]').getAttribute('data-estimate-fit'), 'insufficient')
  await field(en.customContext).fill('1048576')
  assert.equal(await page.locator('[data-estimate-fit]').getAttribute('data-estimate-fit'), 'too-large')
  await field(en.customContext).fill('8192')
  await tab(en.hardwareMode).click()
  assert.equal(await field(en.customContext).inputValue(), '8192')
  await tab(en.modelMode).click()
  assert.equal(await field(en.parametersInput).inputValue(), '8')
  assert.equal(await field(en.keyDimension).inputValue(), '128')
  report.passed.push('Unified memory subtraction, CPU-only RAM, independent cache and custom input validation')

  for (const locale of supportedLocales) {
    await verifySsr(locale)
    const localized = localLlmHardwareCopy[locale.code]
    const ui = localized.ui
    await open(routePath(locale.code))
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 1440 ? 960 : 900 })
      const capacity = field(ui.vram)
      await modelRow(llamaId).waitFor()
      await checkLayout(locale.code, width, 'hardware')
      await page.evaluate(() => window.scrollTo(0, 0))
      await screenshot(`${locale.code}-${width}-hardware`)
      await capacity.fill('-1')
      await page.getByText(ui.invalidSettings, { exact: true }).waitFor()
      assert.equal(await capacity.getAttribute('aria-invalid'), 'true')
      await capacity.fill('0')
      await page.getByText(ui.empty, { exact: true }).waitFor()
      assert.equal(await page.getByText(ui.suggestions.overhead, { exact: true }).isVisible(), true)
      await capacity.fill('8')
      await modelRow(llamaId).waitFor()
      await choose(ui.hardware, ui.unified)
      await checkLayout(locale.code, width, 'unified')
      await choose(ui.hardware, ui.gpu)
      const row = modelRow(llamaId)
      assert.match(await row.locator('[data-column="statusColumn"]').textContent(), new RegExp(ui.status.fits))
      await row.getByRole('button', { name: llamaName, exact: true }).click()
      const details = page.locator('.llm-details-row')
      await details.getByRole('link', { name: ui.architectureSource, exact: true }).waitFor()
      if (width === 390 || width === 320) {
        await row.scrollIntoViewIfNeeded()
        await screenshot(`${locale.code}-${width}-expanded`)
      }
      await details.getByRole('button', { name: ui.view, exact: true }).click()
      assert.equal(await tab(ui.modelMode).getAttribute('aria-selected'), 'true')
      assert.match(await page.locator('[data-estimate-fit]').textContent(), new RegExp(ui.status.fits))
      await checkLayout(locale.code, width, 'model')
      await page.evaluate(() => window.scrollTo(0, 0))
      await screenshot(`${locale.code}-${width}-model`)
      await checkStoryLayout(locale.code, width)
      await tab(ui.hardwareMode).click()
    }
    const languageButton = page.locator('header').getByRole('button', { name: new RegExp(locale.name) })
    const next = supportedLocales[(supportedLocales.indexOf(locale) + 1) % supportedLocales.length]
    await languageButton.click()
    await page.getByRole('menuitem', { name: next.name, exact: true }).click()
    await page.waitForURL(new URL(routePath(next.code), origin).href)
    await page.getByRole('heading', { name: localLlmHardwareCopy[next.code].name, exact: true }).waitFor()
    assert.deepEqual(await page.locator('.tool-story-body p').allTextContents(), localLlmHardwareCopy[next.code].story.paragraphs)
  }
  report.passed.push('Five locales, language switching, SSR and hydration, and four responsive widths')

  onTool = false
  await page.setViewportSize({ width: 1440, height: 960 })
  await open('/en/developer-tools')
  const toolCard = page.locator(`main .tool-card[href="${routePath('en')}"]`)
  await toolCard.waitFor()
  await open('/')
  await toolCard.waitFor()
  const filters = page.locator('.home-filters')
  await filters.getByRole('button', { name: 'Others', exact: true }).click()
  await toolCard.waitFor()
  await filters.getByRole('button', { name: 'All', exact: true }).click()
  await toolCard.waitFor()
  await page.locator('.dockbar-toggle').click()
  await page.locator('.dockbar-search input').fill('LLM hardware')
  await page.locator(`.dockbar-tool-grid a[href="${routePath('en')}"]`).waitFor()
  report.passed.push('Developer Tools, homepage All and Others, and Dock search')

  assert.deepEqual(report.errors, [], 'Chrome errors, console errors or hydration/i18n warnings')
  assert.deepEqual(report.requests, [], 'Unexpected tool requests or leaked input')
  console.log(`${report.browser}: ${report.passed.length} scenarios, ${report.layouts.length} calculator layouts, ${report.storyLayouts.length} story layouts, ${report.ssr.length} SSR locales`)
}
catch (error) {
  report.failure = error.stack
  await screenshot('failure').catch(() => {})
  throw error
}
finally {
  await writeFile(join(evidence, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  await browser.close()
  console.log(`Evidence: ${evidence}`)
}
