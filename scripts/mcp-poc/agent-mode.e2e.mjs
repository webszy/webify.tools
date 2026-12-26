// Paired document, routing and privacy checks. File delivery uses compress-image.e2e.mjs --agent.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { supportedLocales } from '../../app/config/locales.ts'
import { canonicalOrigin } from '../lib/local-e2e.mjs'
import { createLab, origin, toolPath } from './local-session.mjs'
import { recipe, workspaceSelector, target, tool } from './compress-image-contract.mjs'

const root = '.cache/mcp-phase3'
await mkdir(root, { recursive: true })
const evidence = await mkdtemp(join(root, 'documents-'))
console.log(evidence)
const query = '?mode=agent'
const agentPath = toolPath + query
const canonical = canonicalOrigin()
const recentKey = 'webify:recent-tools'
const prior = '["/image-tools/resize-image"]'
const shell = ['.tools-layout > header', '.site-footer', '.dockbar-surface', '.compress-content', '.compression-breadcrumb']
const tag = 'https://www.googletagmanager.com/gtag/js?id=G-WEBIFYTEST'
const report = { ssr: [], visits: [], metrics: {}, passed: false }
const isolatedD1 = process.argv.includes('--isolated-d1')

// Only the disposable local Worker gets real pixel requests. These reads are
// out-of-browser control probes, kept separate from observed page traffic.
async function openCount() {
  const response = await fetch(origin + '/api/tool-stats', { redirect: 'error', cache: 'no-store' })
  assert.equal(response.status, 200)
  return (await response.json())[tool.id] ?? 0
}

async function ssr(path, mode) {
  const response = await fetch(origin + path, { redirect: 'error' })
  assert.equal(response.status, 200)
  const html = await response.text()
  const dom = new JSDOM(html, { url: origin + path })
  try {
    const doc = dom.window.document
    const agent = mode === 'agent'
    const plain = canonical + new URL(origin + path).pathname
    assert.equal(doc.querySelector('link[rel="canonical"]').href, plain)
    assert.equal(doc.querySelector('meta[property="og:url"]').content, plain)
    assert.equal(doc.querySelectorAll('meta[name="robots"]').length, 1)
    assert.equal(doc.querySelector('meta[name="robots"]').content, agent ? 'noindex, nofollow' : 'index, follow')
    const workspace = doc.querySelector(workspaceSelector)
    assert.equal(workspace.dataset.agentMode, mode)
    assert.equal(workspace.dataset.agentState, 'mounting')
    assert.equal(workspace.dataset.agentVersion, recipe.contractVersion)
    for (const selector of shell) assert.equal(!!doc.querySelector(selector), !agent, selector)
    assert.equal(!!doc.querySelector('script[type="application/ld+json"]'), !agent)
    assert.equal(response.headers.get('x-robots-tag'), agent ? 'noindex, nofollow' : null)
    const cache = response.headers.get('cache-control')
    if (agent) {
      assert.equal(cache, 'private, no-store, no-transform')
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
      assert.doesNotMatch(response.headers.get('set-cookie') ?? '', /webify-locale/)
      // Non-English Nuxt JSON includes the privacy policy naming the beacon host.
      // Inspect executable markup and resource hints, then audit all actual browser requests.
      const payload = doc.querySelector('script#__NUXT_DATA__[type="application/json"]:not([src])')
      if (payload) {
        JSON.parse(payload.textContent)
        payload.textContent = ''
      }
      assert.equal(doc.documentElement.outerHTML.match(/googletagmanager\.com|google-analytics\.com|cloudflareinsights\.com|rocket-loader|adsbygoogle|googlesyndication|doubleclick\.net|\/api\/stats\/|\/api\/tool-stats|dock-center\./i)?.[0], undefined)
      assert.equal(doc.querySelectorAll('iframe, [rel="preconnect"], [rel="dns-prefetch"]').length, 0)
      for (const element of doc.querySelectorAll('script[src], link[rel*="preload"], link[rel="prefetch"], link[rel="stylesheet"]')) {
        assert.equal(new URL(element.src || element.href).origin, origin)
      }
    }
    else assert.doesNotMatch(cache || '', /no-transform/)
    report.ssr.push({ path, mode, cache, bytes: Buffer.byteLength(html) })
  }
  finally { dom.window.close() }
}

async function documents() {
  for (const { code } of supportedLocales) {
    const path = '/' + code + tool.url
    await ssr(path, 'normal')
    await ssr(path + query, 'agent')
  }
  await ssr(toolPath, 'normal')
  for (const suffix of ['?mode=unknown', '?mode=agent&mode=agent', '?mode&mode=agent', '?mode=agent&mode=']) {
    await ssr(toolPath + suffix, 'normal')
  }
  await ssr(toolPath + '?x=1&m%6fde=agent', 'agent')
  for (const path of [tool.url, toolPath + '/']) {
    for (const suffix of [query, query + '&mode=agent']) {
      const response = await fetch(origin + path + suffix, { redirect: 'manual' })
      await response.body?.cancel()
      assert.equal(response.status, 301)
      assert.equal(new URL(response.headers.get('location'), origin).href, origin + toolPath + suffix)
    }
  }
  for (const file of ['/sitemap.xml', '/llms.txt', '/llms-full.txt', '/robots.txt']) {
    const response = await fetch(origin + file, { redirect: 'error' })
    assert.equal(response.status, 200)
    const text = await response.text()
    assert.doesNotMatch(text, /mode=agent/i)
    if (file === '/robots.txt') assert.ok(text.includes(canonical + '/sitemap.xml'))
    if (file === '/sitemap.xml' || file === '/llms-full.txt') {
      for (const { code } of supportedLocales) assert.ok(text.includes(canonical + '/' + code + tool.url))
    }
  }
}

async function metrics(page, name, attempts) {
  const summary = await page.evaluate(() => {
    const body = document.body
    const outside = [...body.querySelectorAll('a[href],button,input,select,textarea,summary,[role=button],[tabindex]')]
      .filter(node => !node.closest('[data-agent-tool],.compression-agent,nuxt-devtools-frame')
        && node.tabIndex >= 0 && node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden')
    return { elements: body.querySelectorAll('*').length, visibleChars: [...body.innerText.trim()].length, peripheral: outside.length }
  })
  const snapshot = await page.locator('body').ariaSnapshot()
  await page.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled' })
  report.metrics[name] = { ...summary, accessibilityBytes: Buffer.byteLength(snapshot), httpAttempts: attempts.length }
}

async function session(lab, viewport, run, nativeCache = false) {
  const context = await lab.browser.newContext({
    viewport, reducedMotion: 'reduce',
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: recentKey, value: prior }] }] },
  })
  const errors = []
  const attempts = []
  const sockets = []
  let documentKind
  context.on('request', request => {
    const url = new URL(request.url())
    if (!/^https?:$/.test(url.protocol)) return
    const local = url.origin === origin
    const category = url.href === tag ? 'tag' : !local ? 'thirdParty'
      : url.pathname.startsWith('/api/stats/') ? 'pixel' : url.pathname === '/api/tool-stats' ? 'popularity'
        : request.isNavigationRequest() ? 'document' : /^\/(?:_nuxt\/|_nuxt_icon\/|__nuxt_devtools__\/|favicon\.webp$|site\.webmanifest$|pwa-\d+x\d+\.png$)/.test(url.pathname) ? 'asset' : 'unexpected'
    attempts.push({ category, path: url.pathname })
    if (documentKind === 'agent' && !['document', 'asset'].includes(category)) errors.push('unexpected agent request: ' + category)
    if (request.method() !== 'GET' || request.postDataBuffer() || /MCP_SYNTH_/.test(request.url() + JSON.stringify(request.headers()))) errors.push('unsafe request')
  })
  // All attempted requests above count, including mocks. Unrouted cache checks use the lab's loopback-only proxy.
  if (!nativeCache) {
    await context.route('**/*', route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() !== 'GET' || request.postDataBuffer()) return route.abort()
      if (url.href === tag) return route.fulfill({ contentType: 'application/javascript', body: '' })
      if (url.origin !== origin) return route.abort()
      if (url.pathname.startsWith('/api/') && !isolatedD1) return route.fulfill({ status: 204 })
      return route.continue()
    })
  }
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', error => errors.push(error.message.slice(0, 150)))
  page.on('console', message => {
    if (message.type() === 'error' || /hydration.*mismatch/i.test(message.text())) errors.push(message.text().slice(0, 160))
  })
  page.on('websocket', socket => sockets.push(new URL(socket.url())))
  page.on('download', () => errors.push('unsolicited download'))
  const recent = async () => (await context.storageState()).origins.find(item => item.origin === origin)?.localStorage.find(entry => entry.name === recentKey)?.value
  async function visit(path, kind, action = () => page.goto(origin + path)) {
    const previous = await recent()
    const before = isolatedD1 && await openCount()
    documentKind = kind
    const offset = attempts.length
    const [response] = await Promise.all([
      page.waitForResponse(r => r.request().isNavigationRequest() && r.url() === origin + path && r.status() === 200),
      action(),
    ])
    const agent = kind === 'agent'
    assert.equal(response.headers()['x-robots-tag'] ?? null, agent ? 'noindex, nofollow' : null)
    await page.waitForURL(origin + path)
    if (agent || kind === 'normal') {
      await page.locator(workspaceSelector + '[data-agent-mode="' + kind + '"][data-agent-state="idle"][data-agent-version="1"][data-agent-input-revision="0"][data-agent-execution-id="0"]').waitFor()
      assert.equal(await page.locator(target('source-file')).evaluate(node => node.files.length), 0)
      assert.equal(await page.locator(target('download')).count(), 0)
    }
    else assert.equal(await page.locator('[data-agent-mode]').count(), 0)
    await page.waitForLoadState('networkidle')
    assert.equal(await page.locator('.tool-open-pixel').count(), agent || kind === 'sensitive' ? 0 : 1)
    const traffic = attempts.slice(offset)
    const count = category => traffic.filter(r => r.category === category).length
    const entry = { path, kind, width: viewport.width, nativeCache, http: traffic.length, tag: count('tag'), pixel: count('pixel'), popularity: count('popularity') }
    if (isolatedD1) {
      entry.openDelta = await openCount() - before
      assert.equal(entry.openDelta, Number(kind === 'normal'))
    }
    report.visits.push(entry)
    console.log(entry.kind, path, entry.http)
    assert.deepEqual(traffic.filter(r => ['thirdParty', 'unexpected'].includes(r.category)), [])
    assert.equal(count('document'), 1)
    const tracked = !agent && kind !== 'sensitive'
    assert.equal(entry.tag, Number(tracked))
    assert.equal(entry.pixel, Number(tracked))
    assert.equal(entry.popularity, 0)
    const ga = await page.evaluate(() => ({
      initialized: !!window.gtag || !!window.dataLayer,
      views: window.dataLayer?.filter(command => command[0] === 'event' && command[1] === 'page_view').length ?? 0,
    }))
    assert.deepEqual(ga, { initialized: tracked, views: Number(tracked) })
    if (agent) {
      for (const selector of shell) assert.equal(await page.locator(selector).count(), 0, selector)
      assert.equal(await page.locator('.compression-agent select').inputValue(), path.split('/')[1])
      assert.equal(await page.locator('iframe,script[src*="gtag"]').count(), 0)
      assert.equal(await recent(), previous)
      assert.deepEqual(await page.evaluate(() => caches.keys()), [])
      assert.ok(!traffic.some(r => /dock-center\./.test(r.path)))
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
      assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex, nofollow')
    }
    if (kind === 'normal') {
      assert.equal(JSON.parse(await recent())[0], tool.url)
      for (const selector of shell) assert.equal(await page.locator(selector).count(), 1, selector)
    }
    assert.deepEqual(errors, [])
    return traffic
  }
  try {
    await run(page, visit)
    for (const socket of sockets) assert.ok(socket.host === new URL(origin).host && attempts.some(r => r.path === '/_nuxt/@vite/client'))
    assert.deepEqual(errors, [])
  }
  finally { await context.close() }
}

await documents()
const lab = await createLab()
try {
  report.chrome = lab.browser.version()
  const desktop = { width: 1440, height: 960 }
  const mobile = { width: 390, height: 844 }
  for (const [label, size] of [['desktop', desktop], ['mobile', mobile]]) {
    for (const mode of ['normal', 'agent']) {
      await session(lab, size, async (page, visit) => {
        const traffic = await visit(mode === 'agent' ? agentPath : toolPath, mode)
        await metrics(page, mode + '-' + label, traffic)
      })
    }
  }
  await session(lab, mobile, async (page, visit) => {
    await visit(agentPath, 'agent')
    await page.locator(target('source-file')).setInputFiles(lab.files.normal.path)
    await page.locator(workspaceSelector + '[data-agent-state="ready"]').waitFor()
    await page.locator(target('submit')).click()
    await page.locator(workspaceSelector + '[data-agent-state="completed"]').waitFor()
    await page.locator(target('preview')).click()
    await page.locator(target('preview-download')).click({ trial: true })
    await page.keyboard.press('Escape')
    await visit(agentPath, 'agent', () => page.reload())
    await page.locator(target('source-file')).setInputFiles(lab.files.replacement.path)
    await page.locator(workspaceSelector + '[data-agent-state="ready"]').waitFor()
    for (const { code } of supportedLocales.slice(1)) {
      await visit('/' + code + tool.url + query, 'agent', () => page.locator('.compression-agent select').selectOption(code))
    }
    assert.equal((await page.context().cookies()).some(cookie => cookie.name === 'webify-locale'), false)
    await visit('/es' + tool.url, 'normal', () => page.locator('.compression-agent a').click())
  })
  await session(lab, desktop, async (page, visit) => {
    await visit(toolPath, 'normal')
    // Exercise Nuxt navigation guards in addition to actual links. No application command API is added.
    const navigate = path => page.evaluate(to => { void document.querySelector('#__nuxt').__vue_app__.$nuxt.$router.push(to) }, path)
    await visit(agentPath, 'agent', () => navigate(agentPath))
    await visit(toolPath, 'normal', () => navigate(toolPath))
    await visit(agentPath + '&mode=agent', 'normal')
    await visit(toolPath + '?mode=other', 'normal')
    await visit(agentPath, 'agent')
    const other = '/en/image-tools/resize-image' + query
    await visit(other, 'unsupported', () => navigate(other))
    await visit('/en/privacy-tools/sensitive-file-redactor' + query, 'sensitive')
  })
  await session(lab, desktop, async (page, visit) => {
    await visit(agentPath, 'agent')
    await visit(agentPath, 'agent', () => page.reload())
  }, true)
  report.passed = true
}
finally {
  await lab.close()
  await writeFile(join(evidence, 'results.json'), JSON.stringify(report, null, 2) + '\n')
}
