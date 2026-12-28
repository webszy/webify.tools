// node --experimental-transform-types --import ./scripts/alias-register.mjs scripts/mcp-poc/tool-badge.e2e.mjs [origin] [evidence]
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { chromium } from 'playwright-core'
import { registration } from '../../app/agent/registry.ts'
import { defaultLocale, supportedLocales } from '../../app/config/locales.ts'
import { tools } from '../../app/data/tools.ts'
import { buildLocalePath } from '../../app/utils/locale.ts'
import { listTools } from '../../server/services/mcp/catalog.ts'
import { canonicalOrigin, chromeOptions, closeBrowser, localOrigin } from '../lib/local-e2e.mjs'

const origin = localOrigin(process.argv[2])
const evidence = process.argv[3] ?? '.cache/p92/screens'
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch(chromeOptions())
const report = { browser: browser.version(), visits: [], layouts: [], navigation: [], errors: [] }
const selector = 'main a.mcp-ready-badge'

async function visit(page, tool, code, agent = false) {
  const path = buildLocalePath(code, tool.url)
  const url = origin + path + (agent ? '?mode=agent' : '')
  const expected = !agent && listTools(code, false).tools.some(card => card.toolId === tool.id)
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' })
  assert.equal(response.status(), 200, url)
  assert.equal(response.url(), url)
  const doc = JSDOM.fragment(await response.text())
  assert.equal(doc.querySelector('link[rel="canonical"]').href, canonicalOrigin() + path)
  assert.equal(doc.querySelector('meta[name="robots"]').content, agent ? 'noindex, nofollow' : 'index, follow')
  assert.equal(doc.querySelectorAll('main h1').length, 1)
  assert.doesNotMatch(doc.querySelector('main h1').textContent, /MCP Ready/)
  assert.equal(doc.querySelectorAll('.mcp-ready-badge').length, Number(expected), url)
  const root = doc.querySelector('[data-agent-tool]')
  const mode = agent ? 'agent' : 'normal'
  if (expected || agent) {
    assert.equal(doc.querySelectorAll('[data-agent-tool]').length, 1, url)
    assert.equal(root.dataset.agentTool, tool.id, url)
    assert.equal(root.dataset.agentMode, mode, url)
  }
  if (agent) {
    assert.equal(response.headers()['x-robots-tag'], 'noindex, nofollow')
    assert.equal(response.headers()['cache-control'], 'private, no-store, no-transform')
    assert.ok(doc.querySelector('[data-agent-mode="agent"]'))
    assert.equal(doc.querySelector(`a[href="${buildLocalePath(code, '/mcp')}"]`), null)
  }
  if (expected) {
    const catalog = await import(`../../app/i18n/${code}.ts`)
    const label = (catalog.messages ?? catalog.en).mcp.badgeLabel
    const badge = doc.querySelector(selector)
    assert.equal(badge.textContent.trim(), 'MCP Ready')
    assert.equal(badge.getAttribute('href'), buildLocalePath(code, '/mcp'))
    assert.ok(!badge.target && !badge.hasAttribute('download') && !badge.closest('[data-agent-id]'), url)
    assert.match(label, /MCP Ready/)
    assert.equal(badge.getAttribute('aria-label'), label)
    assert.equal(badge.title, label)
    const heading = doc.querySelector('main h1').parentElement
    assert.equal(heading.tagName, 'HEADER', url)
    assert.equal(badge.parentElement, heading, url)
    // Some pages bind the contract to the whole page, others to the workspace below the title.
    const pageRoot = root.matches('main > [data-agent-tool]') && heading.parentElement === root
    assert.equal(badge.closest('[data-agent-tool]'), pageRoot ? root : null, url)
    const order = heading.querySelectorAll('h1, .mcp-ready-badge, p')
    assert.equal(order[0].tagName, 'H1')
    assert.equal(order[1], badge)
    assert.equal(order[2].tagName, 'P')
  }
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  assert.equal(await page.locator('.mcp-ready-badge').count(), Number(expected), url)
  if (expected || agent) {
    assert.equal(await page.locator(`[data-agent-tool="${tool.id}"][data-agent-mode="${mode}"]`).count(), 1, url)
  }
  if (agent) assert.equal(await page.locator(`a[href="${buildLocalePath(code, '/mcp')}"]`).count(), 0, url)
  report.visits.push({ path, agent, expected, status: registration(tool.id)?.status ?? 'unregistered' })
}

async function checkLayout(page, code, width) {
  await page.setViewportSize({ width, height: 900 })
  await page.mouse.move(0, 0)
  const badge = page.locator(selector)
  const height = await badge.evaluate(async (element) => {
    await document.fonts.ready
    const rect = element.getBoundingClientRect()
    if (document.documentElement.scrollWidth > innerWidth || rect.left < 0 || rect.right > innerWidth) return 0
    return rect.height
  })
  assert.ok(height >= (width <= 390 ? 44 : 32), `${code} at ${width}px: clipped or small badge`)
  if (code === defaultLocale && [1440, 390].includes(width)) {
    await page.screenshot({ path: join(evidence, `${code}-${width}.png`), animations: 'disabled',
      style: '#nuxt-devtools-container { display: none !important; }' })
  }
  await badge.click({ trial: true })
  report.layouts.push({ code, width, height })
}

try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  const fail = message => report.errors.push(message)
  page.on('popup', () => fail('Unexpected popup'))
  page.on('pageerror', error => fail(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || /hydration.*mismatch/i.test(message.text())) fail(message.text())
  })
  await page.exposeFunction('onClipboardAccess', () => fail('Unexpected clipboard access'))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: window.onClipboardAccess, readText: window.onClipboardAccess } })
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.pathname === '/api/mcp') fail('Unexpected browser MCP request')
    if (url.origin !== origin || url.pathname.startsWith('/api/stats/')) return route.fulfill({ status: 204 })
    return route.continue()
  })

  for (const { code } of supportedLocales) {
    const cards = listTools(code, false).tools
    const sample = cards.find(card => card.toolId === 'compress-image') ?? cards[0]
    assert.ok(sample, 'A public tool is needed to exercise badge activation')
    const tool = tools.find(item => item.id === sample.toolId)
    const destination = origin + buildLocalePath(code, '/mcp')
    await visit(page, tool, code)
    for (const width of [1440, 768, 390, 320]) await checkLayout(page, code, width)
    await page.locator(selector).click()
    await page.waitForURL(destination)
    await page.locator(`[data-mcp-tool="${tool.id}"]`).waitFor()
    assert.equal(await page.locator(selector).count(), 0)
    report.navigation.push({ code, method: 'click' })
    await visit(page, tool, code, true)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  const representative = tools.find(item => item.id === listTools(defaultLocale, false).tools[0].toolId)
  await visit(page, representative, defaultLocale)
  const pill = page.locator(selector + ' .mcp-pill')
  const border = await pill.evaluate((el) => {
    const style = getComputedStyle(el)
    return { radius: parseFloat(style.borderRadius), height: el.getBoundingClientRect().height, color: style.borderColor }
  })
  assert.ok(border.radius >= border.height / 2, 'Visible badge has fully rounded ends')
  await pill.hover()
  assert.notEqual(await pill.evaluate(el => getComputedStyle(el).borderColor), border.color, 'Hover changes the border')
  await page.mouse.move(0, 0)
  const focused = page.locator(selector + ':focus-visible')
  for (let i = 0; i < 20 && !await focused.count(); i++) await page.keyboard.press('Tab')
  assert.equal(await focused.count(), 1, 'Badge reachable by Tab')
  assert.ok(await focused.evaluate((link) => {
    const style = getComputedStyle(link)
    return parseFloat(style.outlineWidth) > 0 || style.boxShadow !== 'none'
  }), 'Keyboard focus is visible')
  await page.keyboard.press('Enter')
  await page.waitForURL(origin + buildLocalePath(defaultLocale, '/mcp'))
  report.navigation.push({ code: defaultLocale, method: 'Enter' })

  const publicIds = new Set(listTools(defaultLocale, false).tools.map(card => card.toolId))
  assert.ok(!publicIds.has('document-viewer'), 'An unsupported tool is needed as a negative control')
  for (const id of new Set([...publicIds, 'merge-pdf', 'video-contact-sheet', 'word-counter', 'document-viewer'])) {
    const tool = tools.find(item => item.id === id)
    await visit(page, tool, defaultLocale)
    if (publicIds.has(id)) await visit(page, tool, defaultLocale, true)
  }
  assert.deepEqual(report.errors, [])
  console.log(report.visits.length, 'SSR and hydrated pages,', report.layouts.length, 'layouts,', report.navigation.length, 'badge navigations passed')
}
finally {
  await closeBrowser(browser)
  await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2))
}
