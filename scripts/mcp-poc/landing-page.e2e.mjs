// node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/landing-page.e2e.mjs [origin] [evidence]
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { chromium } from 'playwright-core'
import { defaultLocale, supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { mcpCopy, mcpPrompt } from '../../app/i18n/mcp.ts'
import { buildLocalePath } from '../../app/utils/locale.ts'
import { localeAlternates } from '../../app/utils/locale-seo.ts'
import { listTools } from '../../server/services/mcp/catalog.ts'
import { canonicalOrigin, chromeOptions, closeBrowser, localOrigin } from '../lib/local-e2e.mjs'

const origin = localOrigin(process.argv[2])
const evidence = process.argv[3] ?? '.cache/p91/screens'
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch(chromeOptions())
const report = { browser: browser.version(), ssr: [], layouts: [], clipboard: [], errors: [] }

function checkServerPage(doc, { code, htmlLang }, messages, cards) {
  const localized = buildLocalePath(code, '/mcp')
  const copy = mcpCopy[code]
  assert.equal(doc.documentElement.lang, htmlLang)
  assert.equal(doc.title, messages.mcp.seoTitle)
  assert.equal(doc.querySelector('meta[name="description"]').content, messages.mcp.seoDescription)
  assert.equal(doc.querySelector('meta[name="robots"]').content, 'index, follow')
  assert.equal(doc.querySelector('link[rel="canonical"]').href, canonicalOrigin() + localized)
  assert.deepEqual([...doc.querySelectorAll('link[hreflang]')].map(({ hreflang, href }) => ({ hreflang, href })),
    localeAlternates(canonicalOrigin(), '/mcp'))
  assert.equal(doc.querySelector(`header nav a[href="${localized}"][aria-current="page"]`).textContent.trim(), 'MCP')
  assert.equal(doc.querySelector(`footer a[href="${localized}"]`).textContent.trim(), 'Webify MCP')
  const article = doc.querySelector('article.mcp-page')
  const text = selector => article.querySelector(selector).textContent.replace(/\s+/g, ' ').trim()
  for (const phrase of ['Webify MCP', messages.mcp.title]) assert.ok(text('h1').includes(phrase), phrase)
  assert.ok(article.textContent.replace(/\s+/g, ' ').includes(messages.mcp.lead))
  assert.equal(text('#setup [data-mcp-prompt]'), mcpPrompt)
  assert.equal(text('button[data-copy-prompt]'), copy.setup.copy)
  for (const [id, section] of [['setup', copy.setup], ['how-it-works', copy.workflow], ['why-webify', copy.why], ['supported-tools', copy.tools]]) {
    assert.ok(text('#' + id).includes(section.title), section.title)
  }

  const list = article.querySelector('#supported-tools')
  assert.equal(text('[data-mcp-total]'), String(cards.length))
  assert.equal(list.querySelectorAll('a').length, cards.length)
  const groups = Object.groupBy(cards, card => card.category)
  assert.equal(list.querySelectorAll('[data-mcp-category]').length, Object.keys(groups).length)
  for (const [slug, members] of Object.entries(groups)) {
    const category = list.querySelector(`[data-mcp-category="${slug}"]`)
    assert.ok(category.textContent.includes(messages.categories[slug].name))
    assert.equal(category.querySelector('[data-mcp-count]').textContent.trim(), String(members.length))
    for (const { toolId, name, description } of members) {
      const link = category.querySelector(`a[data-mcp-tool="${toolId}"]`)
      assert.equal(link.getAttribute('href'), buildLocalePath(code, tools.find(tool => tool.id === toolId).url))
      for (const phrase of [name, description]) assert.ok(link.textContent.includes(phrase), phrase)
    }
  }
}

async function checkCopy(page, code) {
  const button = page.locator('#setup button[data-copy-prompt]')
  const { copy, copied, failed } = mcpCopy[code].setup
  await button.click()
  await button.filter({ hasText: copied }).waitFor()
  assert.deepEqual(await page.evaluate(() => window.writes), [mcpPrompt])
  await button.filter({ hasText: copy }).waitFor({ timeout: 6000 })
  await button.click()
  const alert = page.locator('#setup [role="alert"]')
  await alert.waitFor()
  assert.equal((await alert.textContent()).trim(), failed)
  assert.deepEqual(await page.evaluate(() => window.writes), [mcpPrompt, mcpPrompt])
  await page.locator('[data-mcp-prompt]').click({ clickCount: 3 })
  assert.equal(await page.evaluate(() => getSelection().toString().trim()), mcpPrompt)
  report.clipboard.push(code)
}

try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  // Exercise both permission outcomes without reading or changing the host clipboard.
  await page.addInitScript(() => {
    window.writes = []
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(value) {
        if (window.writes.push(value) > 1) throw new DOMException('Denied', 'NotAllowedError')
      },
    } })
    document.addEventListener('copy', event => event.preventDefault())
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/mcp') report.errors.push('Unexpected browser MCP request')
    if (url.origin !== origin) return route.fulfill({ status: 204 })
    return route.continue()
  })
  page.on('pageerror', error => report.errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || /hydration.*mismatch/i.test(message.text())) report.errors.push(message.text())
  })

  for (const locale of supportedLocales) {
    const { code } = locale
    const catalog = await import(`../../app/i18n/${code}.ts`)
    const cards = listTools(code, false).tools
    const path = buildLocalePath(code, '/mcp')
    for (const route of code === defaultLocale ? ['/mcp', path] : [path]) {
      const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' })
      assert.equal(response.status(), 200, route)
      assert.equal(response.url(), origin + route)
      const dom = new JSDOM(await response.text())
      try { checkServerPage(dom.window.document, locale, catalog.messages ?? catalog.en, cards) }
      finally { dom.window.close() }
      await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
      const ids = await page.locator('#supported-tools a').evaluateAll(links => links.map(link => link.dataset.mcpTool))
      assert.deepEqual(ids.sort(), cards.map(card => card.toolId).sort())
      report.ssr.push({ route, ids })
    }
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      const overflow = await page.evaluate(async () => {
        await document.fonts.ready
        const elements = document.querySelectorAll('.mcp-page :is(h1, h2, button, [data-mcp-prompt], [data-mcp-tool])')
        return Math.max(document.documentElement.scrollWidth - innerWidth, ...Array.from(elements, el => el.scrollWidth - el.clientWidth))
      })
      assert.ok(overflow <= 0, `${code} ${width}px overflows by ${overflow}px`)
      await page.locator(`header nav a[href="${path}"]`).click({ trial: true })
      await page.locator('[data-copy-prompt]').click({ trial: true })
      report.layouts.push({ code, width, overflow })
      if (width === 1440 || width === 390) {
        // Position the fixed site dock at the bottom of the full-page capture.
        const height = await page.evaluate(() => document.documentElement.scrollHeight)
        await page.setViewportSize({ width, height })
        await page.screenshot({ path: join(evidence, `${code}-${width}.png`), fullPage: true, animations: 'disabled',
          style: '#nuxt-devtools-container { display: none !important; }' })
      }
    }
    await checkCopy(page, code)
    assert.deepEqual(report.errors, [])
    console.log(code, cards.length, 'public tools, SSR, layouts and clipboard passed')
  }
}
finally {
  await closeBrowser(browser)
  await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2))
}
