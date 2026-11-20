import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { tools } from '../app/data/tools.ts'
import { toolGuideCopy, toolGuideLinks } from '../app/i18n/tool-guides/index.ts'
import { loadSources } from './lib/llms.mjs'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-tool-content-evidence')
const { catalogs } = await loadSources()
const widths = [1440, 768, 390, 320]
const ready = tools.filter(tool => tool.status === 'ready' && tool.indexable)
const cases = ready.flatMap(tool => supportedLocales.map(locale => ({ tool, locale })))
const screenshots = new Set(['convert-image', 'exif-viewer', 'split-pdf', 'video-contact-sheet'])
const browser = await chromium.launch({ channel: 'chrome' })
const report = { origin, chrome: browser.version(), layouts: [], languageSwitches: [], failures: [], console: [], requests: [], pageMetrics: {} }
const normalize = value => value?.replace(/\s+/g, ' ').trim()
const viewport = width => ({ width, height: 900 })

async function auditedPage() {
  const context = await browser.newContext({ viewport: viewport(widths[0]), reducedMotion: 'reduce', serviceWorkers: 'block' })
  const page = await context.newPage()
  page.on('pageerror', error => report.console.push({ page: page.url(), message: error.message }))
  page.on('console', (message) => {
    if (message.type() === 'error' || /hydration.*mismatch/i.test(message.text())) {
      report.console.push({ page: page.url(), message: message.text() })
    }
  })
  page.on('response', (response) => {
    if (response.status() >= 400) report.requests.push({ page: page.url(), status: response.status(), url: response.url() })
  })
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!['http:', 'https:'].includes(url.protocol)) return
    const endpoint = `${url.origin}${url.pathname}`
    const pageMetrics = url.protocol === 'https:'
      && (url.hostname === 'www.googletagmanager.com' && ['/gtag/js', '/td', '/a'].includes(url.pathname)
        || ['www.google.com', 'www.google-analytics.com', 'region1.google-analytics.com'].includes(url.hostname) && url.pathname === '/g/collect')
    if (pageMetrics) {
      report.pageMetrics[endpoint] = (report.pageMetrics[endpoint] ?? 0) + 1
    }
    else if (url.origin !== origin || !['GET', 'HEAD'].includes(request.method()) || request.postData()) {
      report.requests.push({ page: page.url(), method: request.method(), url: `${url.origin}${url.pathname}` })
    }
  })
  return { page, context }
}

async function open(page, path) {
  const response = await page.goto(`${origin}${path}`, { waitUntil: 'domcontentloaded' })
  assert.equal(response?.status(), 200, path)
  assert.equal(new URL(page.url()).pathname, path, 'Canonical route opens directly')
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}

async function checkLayout(page, width) {
  await page.setViewportSize(viewport(width))
  const geometry = await page.evaluate(() => {
    const pickers = [...document.querySelectorAll('main .file-picker')].filter(node =>
      node.getClientRects().length && !node.closest('.transform-layout, .smart-print-workspace'))
    const guideOverflow = [...document.querySelectorAll('main .tool-guide, main .tool-guide h2, main .tool-guide p, main .tool-guide li')]
      .find(node => node.scrollWidth > node.clientWidth + 1)
    return {
      width: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      pickerWidth: pickers.length === 1 ? pickers[0].getBoundingClientRect().width : null,
      guideOverflow: guideOverflow?.tagName ?? null,
    }
  })
  assert.equal(geometry.width, width)
  assert.ok(geometry.documentWidth <= width + 1, `Page width ${geometry.documentWidth} at viewport ${width}`)
  assert.equal(geometry.guideOverflow, null, 'Guidance wraps without clipping')
  if (geometry.pickerWidth !== null) assert.ok(geometry.pickerWidth <= 961, `Standalone picker width ${geometry.pickerWidth}`)
  return geometry.pickerWidth
}

async function checkFaq(page, guide) {
  if (!guide?.faq?.length) return false
  const details = page.locator('[data-guide-faq] details').first()
  const summary = details.locator('summary')
  assert.equal(normalize(await summary.innerText()), normalize(guide.faq[0].question))
  await summary.evaluate(node => node.scrollIntoView({ block: 'center' }))
  assert.ok(await summary.evaluate((node) => {
    const bounds = node.getBoundingClientRect()
    const top = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
    return top === node || node.contains(top)
  }), 'The FAQ is reachable above the dock and sticky header')
  await summary.focus()
  await page.keyboard.press('Enter')
  await details.locator('p').waitFor({ state: 'visible' })
  assert.equal(normalize(await details.locator('p').innerText()), normalize(guide.faq[0].answer))
  return true
}

async function auditRoute(page, { tool, locale }) {
  const path = `/${locale.code}${tool.url}`
  await open(page, path)
  assert.equal(await page.locator('html').getAttribute('lang'), locale.htmlLang)
  assert.equal(await page.title(), catalogs[locale.code].tools[tool.id].seoTitle)
  assert.equal(await page.locator('main h1').count(), 1)
  const guide = toolGuideCopy(locale.code, tool.id)
  if (guide) {
    const links = await page.locator('[data-guide-related] a').evaluateAll(items => items.map(item => item.getAttribute('href')))
    assert.deepEqual(links, toolGuideLinks(guide).map(item => `/${locale.code}${item.url}`))
  }
  for (const width of widths) {
    const pickerWidth = await checkLayout(page, width)
    const keyboardFaq = await checkFaq(page, guide)
    if (keyboardFaq) {
      await checkLayout(page, width)
      if (screenshots.has(tool.id) && (locale.code === 'en' || locale.code === 'es' && width === 320)) {
        await page.screenshot({ path: join(evidence, `${tool.id}-${locale.code}-${width}.png`) })
      }
      await page.keyboard.press('Space')
      await page.locator('[data-guide-faq] details').first().locator('p').waitFor({ state: 'hidden' })
    }
    if (tool.id === 'local-llm-hardware-calculator' && locale.code === 'es' && width === 320) {
      await page.screenshot({ path: join(evidence, `${tool.id}-${locale.code}-${width}.png`) })
    }
    report.layouts.push({ path, width, pickerWidth, keyboardFaq })
  }
}

await mkdir(evidence, { recursive: true })
try {
  const workers = Array.from({ length: 4 }, (_, index) => cases.filter((_, offset) => offset % 4 === index))
  await Promise.all(workers.map(async (assigned) => {
    const { page, context } = await auditedPage()
    try {
      for (const item of assigned) {
        try { await auditRoute(page, item) }
        catch (error) { report.failures.push({ tool: item.tool.id, locale: item.locale.code, message: error.message }) }
      }
    }
    finally { await context.close() }
  }))

  const { page, context } = await auditedPage()
  try {
    const path = '/metadata-tools/exif-viewer'
    for (const [index, locale] of supportedLocales.entries()) {
      const next = supportedLocales[(index + 1) % supportedLocales.length]
      await open(page, `/${locale.code}${path}`)
      const label = catalogs[locale.code].nav.languageCurrent.replace('{name}', locale.name)
      await page.getByRole('button', { name: label }).click()
      await page.getByRole('menuitem', { name: next.name, exact: true }).click()
      await page.waitForURL(`**/${next.code}${path}`)
      await page.getByRole('heading', { level: 1, name: catalogs[next.code].tools['exif-viewer'].name }).waitFor()
      assert.equal(await page.locator('html').getAttribute('lang'), next.htmlLang)
      report.languageSwitches.push(`${locale.code} → ${next.code}`)
    }
  }
  finally { await context.close() }
}
finally {
  await browser.close()
  await writeFile(join(evidence, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
  console.log(`Chrome ${report.chrome}: ${report.layouts.length}/${cases.length * widths.length} layouts, ${report.languageSwitches.length} language switches`)
}

assert.deepEqual(report.failures, [])
assert.deepEqual(report.console, [])
assert.deepEqual(report.requests, [])
