import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import MarkdownIt from 'markdown-it'
import { JSDOM } from 'jsdom'
import test from 'node:test'
import { buildLocalePath } from '../app/utils/locale.ts'
import { pageCanonicalUrl } from '../app/utils/locale-seo.ts'
import { getIndexablePublicPaths } from '../app/utils/public-paths.ts'
import { mcpCopy, mcpPrompt } from '../app/i18n/mcp.ts'
import { MAX_FRAMES } from '../app/processing/video-frame-extractor/timestamps.ts'
import { listTools } from '../server/services/mcp/catalog.ts'
import { createInventory, loadSources, renderDocuments, siteOrigin, validateDocuments, validateInventory, validateUrl } from './lib/llms.mjs'

const sources = await loadSources()
const inventory = createInventory(sources)
const documents = renderDocuments(sources, inventory)
// Compare semantic text: authored labels such as [REDACTED] are escaped in Markdown.
const fullText = new JSDOM(new MarkdownIt({ html: false }).render(documents['llms-full.txt'])).window.document.body.textContent.replace(/\s+/g, ' ')

test('all sitemap pages exist and each locale uses its authored SEO and tool facts', async () => {
  await validateInventory(inventory, sources)
  const bases = getIndexablePublicPaths(sources.categories, sources.registeredTools)
  assert.equal(inventory.length, bases.length * sources.locales.length)
  for (const locale of sources.locales) {
    const pages = inventory.filter(page => page.locale === locale.code)
    assert.deepEqual(pages.map(page => page.path), bases)
    for (const page of pages) {
      assert.equal(page.url, pageCanonicalUrl(siteOrigin, locale.code, buildLocalePath(locale.code, page.path), true))
      if (page.tool) {
        const copy = sources.catalogs[locale.code].tools[page.tool.id]
        assert.equal(page.title, copy.seoTitle)
        assert.equal(page.description, copy.seoDescription)
        for (const fact of Object.values(copy.facts)) assert.ok(fullText.includes(fact.replace(/\s+/g, ' ')), `${locale.code}/${page.tool.id}: missing authored fact`)
      }
    }
  }
})

test('canonical URLs reject wrong hosts, credentials, queries, fragments and legacy homepage aliases', () => {
  for (const url of [
    'http://webify.tools/', 'https://other.example/', 'https://webify.tools.evil.example/',
    'https://user@webify.tools/', 'https://webify.tools/?q=x', 'https://webify.tools/#section',
    'https://webify.tools/en/', 'https://webify.tools/en/about/', 'https://webify.tools/a/../about',
    '/en/about',
  ]) assert.throws(() => validateUrl(url), undefined, url)
  assert.equal(validateUrl('https://webify.tools/'), 'https://webify.tools/')
  assert.equal(validateUrl('https://webify.tools/zh-cn/'), 'https://webify.tools/zh-cn/')
})

test('Coming Soon, noindex, redirects, private endpoints and unknown routes stay outside inventory', () => {
  const paths = new Set(inventory.map(page => page.path))
  for (const tool of sources.registeredTools.filter(tool => tool.status === 'coming')) {
    assert.ok(!paths.has(tool.url))
    assert.ok(!documents['llms.txt'].includes(tool.url))
    assert.ok(!documents['llms-full.txt'].includes(`](${siteOrigin}/en${tool.url})`))
    assert.ok(documents['llms-full.txt'].includes(`${sources.catalogs.en.tools[tool.id].name}** — Coming Soon.`))
  }
  for (const path of ['/refund-policy', '/pdf-tools', '/metadata-tools/remove-metadata', '/video-tools/extract-video-frames', '/api/me', '/dashboard', '/does-not-exist']) assert.ok(!paths.has(path))
  const broken = structuredClone(sources)
  broken.registeredTools.push({ id: 'test', url: '/missing', category: 'image-tools', status: 'ready', indexable: true })
  assert.throws(() => createInventory(broken), /Missing content/)
})

test('missing facts, duplicate routes and unknown status fail instead of publishing incomplete documentation', () => {
  const missing = structuredClone(sources)
  delete missing.catalogs.ja.tools['exif-viewer'].facts.input
  assert.throws(() => createInventory(missing), /Missing content/)
  const duplicate = structuredClone(sources)
  duplicate.registeredTools.push({ ...duplicate.registeredTools[0], id: 'other' })
  assert.throws(() => createInventory(duplicate), /Duplicate tool route/)
  const experimental = structuredClone(sources)
  experimental.registeredTools[0].status = 'experimental'
  assert.throws(() => createInventory(experimental), /Unknown availability/)
})

test('new eligible tools and status changes flow from the registry without a URL count constant', () => {
  const changed = structuredClone(sources)
  // The live registry may contain only completed tools. Make the status-change
  // fixture explicit so graduating its final placeholder cannot break this test.
  const planned = changed.registeredTools.at(-1)
  planned.status = 'coming'
  planned.indexable = false
  const before = createInventory(changed)
  assert.ok(!before.some(page => page.tool?.id === planned.id))
  planned.status = 'ready'
  planned.indexable = true
  planned.localOnly = true
  for (const catalog of Object.values(changed.catalogs)) {
    catalog.tools[planned.id].facts = catalog.tools['resize-image'].facts
  }
  const nextInventory = createInventory(changed)
  assert.equal(nextInventory.length, before.length + sources.locales.length)
  assert.ok(nextInventory.some(page => page.tool?.id === planned.id))
  const hidden = changed.registeredTools.find(tool => tool.id === 'exif-viewer')
  hidden.indexable = false
  assert.ok(!createInventory(changed).some(page => page.tool?.id === hidden.id))
})

test('MCP documents one setup prompt, localized boundaries and only production tools', () => {
  assert.ok(documents['llms.txt'].includes(`[Webify MCP](${siteOrigin}/en/mcp) — ${sources.catalogs.en.mcp.seoDescription}`))
  assert.equal(mcpPrompt, `Connect to Webify MCP at ${siteOrigin}/api/mcp and use its execution recipes to run tools locally in my browser.`)
  for (const { code } of sources.locales) {
    const page = inventory.find(item => item.path === '/mcp' && item.locale === code)
    assert.equal(page.kind, 'general')
    const messages = sources.catalogs[code]
    assert.equal(page.name, `Webify MCP ${messages.mcp.title}`)
    const entry = documents['llms-full.txt'].split(`- Canonical URL: [${page.url}]`)[1].split('\n##### ')[0]
    const { setup, workflow, why, tools } = mcpCopy[code]
    const supported = listTools(code, false).tools
    const content = JSDOM.fragment(new MarkdownIt({ html: false }).render(entry))
    for (const text of [messages.mcp.lead, setup.title, setup.hint, setup.compatibility, setup.permission, workflow.title,
      ...workflow.steps.flatMap(({ role, title, body }) => [role, title, body]), workflow.note, why.title,
      ...why.features.flatMap(({ title, body }) => [title, body]), `${tools.title} (${supported.length})`, tools.subtitle]) {
      assert.ok(content.textContent.includes(text), `${code} MCP: ${text}`)
    }
    assert.equal(content.querySelector('pre code.language-text')?.textContent.trim(), mcpPrompt)
    assert.doesNotMatch(entry.replace(mcpPrompt, ''), /Status: Available|\/api\/mcp|\/mcp\/(docs|registry\.json)|codex mcp|mode=agent/)
    const links = [...content.querySelectorAll('a')]
    assert.equal(links.length, supported.length)
    for (const { toolId, name, description } of supported) {
      const url = inventory.find(item => item.locale === code && item.tool?.id === toolId).url
      const anchor = links.find(item => item.href === url)
      assert.equal(anchor?.textContent, name)
      assert.ok(anchor.closest('li').textContent.includes(description))
    }
    for (const { slug } of sources.categories) {
      const count = supported.filter(item => item.category === slug).length
      assert.equal(content.textContent.includes(`${messages.categories[slug].name} (${count})`), count > 0)
    }
  }
})

test('specific implementation and privacy boundaries survive generation', () => {
  const full = documents['llms-full.txt']
  assert.ok(full.includes(`Up to ${MAX_FRAMES} frames per extraction`))
  for (const phrase of [
    'No OCR', 'mismatched formats', 'Remote images are blocked in that frame',
    'use solid cover for sensitive details', 'PNG metadata may remain',
    'it does not remove metadata', 'Full offline use is not currently supported',
    'Loading pages and resources still makes normal network requests',
    'WebP inspection reads EXIF, not XMP or IPTC',
  ]) assert.ok(full.includes(phrase), phrase)
  assert.ok(!full.includes('The viewer is built so that it cannot.'))
  assert.ok(!full.includes('the viewer works offline once the page has loaded'))
})

test('UTF-8 Markdown output is deterministic, complete and synchronized with checked-in assets', async () => {
  validateDocuments(documents, inventory)
  assert.deepEqual(renderDocuments(sources), documents)
  for (const [name, source] of Object.entries(documents)) {
    const bytes = await readFile(new URL(`../public/${name}`, import.meta.url))
    assert.equal(new TextDecoder('utf-8', { fatal: true }).decode(bytes), source, `${name} is stale`)
  }
  const duplicate = { ...documents, 'llms-full.txt': documents['llms-full.txt'] + `\n- Canonical URL: [${inventory[0].url}](${inventory[0].url})\n` }
  assert.throws(() => validateDocuments(duplicate, inventory), /every URL exactly once/)
  const stale = { ...documents, 'llms.txt': documents['llms.txt'] + '\n[Stale](https://webify.tools/en/missing)\n' }
  assert.throws(() => validateDocuments(stale, inventory), /nonpublic or stale link/)
  const upstream = 'https://github.com/heydeer/slimdeer'
  assert.equal(documents['llms-full.txt'].split(`](${upstream})`).length - 1, sources.locales.length)
  const wrongSource = { ...documents, 'llms-full.txt': documents['llms-full.txt'].replace(upstream, `${upstream}-other`) }
  assert.throws(() => validateDocuments(wrongSource, inventory), /Unexpected URL origin/)
})

test('the complete CLI works with network, DNS and socket APIs disabled and no Nuxt server', () => {
  const denyNetwork = `
    import http from 'node:http'; import https from 'node:https';
    import net from 'node:net'; import tls from 'node:tls';
    import dns from 'node:dns'; import dnsPromises from 'node:dns/promises';
    import { syncBuiltinESMExports } from 'node:module';
    const deny = () => { throw new Error('Network is forbidden during llms generation') };
    globalThis.fetch = deny; globalThis.WebSocket = class { constructor() { deny() } };
    for (const module of [http, https]) { module.request = deny; module.get = deny; }
    net.connect = deny; net.createConnection = deny; net.Socket.prototype.connect = deny;
    tls.connect = deny;
    for (const module of [dns, dnsPromises]) {
      for (const name of Object.keys(module)) if (/^(lookup|resolve|reverse)/.test(name)) module[name] = deny;
    }
    syncBuiltinESMExports();
  `
  const result = spawnSync(process.execPath, [
    '--import', `data:text/javascript,${encodeURIComponent(denyNetwork)}`,
    '--experimental-transform-types', '--import', './scripts/alias-register.mjs',
    'scripts/generate-llms.mjs', '--check',
  ], { cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8', timeout: 30_000 })
  assert.equal(result.status, 0, `${result.error ?? ''}\n${result.stderr}\n${result.stdout}`)
  assert.ok(result.stdout.includes(`${inventory.length} unique public URLs`))
})
