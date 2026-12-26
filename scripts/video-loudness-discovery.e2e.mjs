import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'

import { tools } from '../app/data/tools.ts'
import { defaultLocale, supportedLocales } from '../app/config/locales.ts'
import './alias-register.mjs'

const { buildLocalePath } = await import('../app/utils/locale.ts')
const origin = process.argv[2] ?? 'http://127.0.0.1:3001'
const evidence = process.argv[3] ?? 'docs/audits/video-loudness-2026-10-29'
const xmlResponse = await fetch(`${origin}/sitemap.xml`)
assert.equal(xmlResponse.status, 200)
const xml = await xmlResponse.text()
const dom = new JSDOM(xml, { contentType: 'application/xml' })
const urls = [...dom.window.document.getElementsByTagName('loc')].map(element => element.textContent)
dom.window.close()
assert.equal(new Set(urls).size, urls.length)
const report = { sitemap: { status: xmlResponse.status, urls: urls.length, xmlValid: true }, documents: [], pages: [], redirects: [], legacy404: [] }
async function checkRoute(path, target) {
  const response = await fetch(origin + path, { redirect: 'manual' })
  await response.body?.cancel()
  if (target) {
    assert.equal(response.status, 301, path)
    assert.equal(new URL(response.headers.get('location'), origin).pathname, target)
    report.redirects.push({ path, target })
  }
  else {
    assert.equal(response.status, 404, path)
    report.legacy404.push(path)
  }
}
const loudness = tools.filter(tool => ['increase-video-volume', 'decrease-video-volume'].includes(tool.id))
assert.equal(loudness.length, 2)
for (const tool of loudness) {
  assert.ok(tool.status === 'ready' && tool.indexable && tool.category === 'video-tools')
  await checkRoute(tool.url, buildLocalePath(defaultLocale, tool.url))
  await checkRoute('/' + tool.id)
}
for (const { code } of supportedLocales) {
  const category = buildLocalePath(code, '/' + loudness[0].category)
  const listing = await fetch(origin + category, { redirect: 'error' })
  assert.equal(listing.status, 200)
  const index = new JSDOM(await listing.text())
  for (const tool of loudness) {
    const path = buildLocalePath(code, tool.url)
    assert.ok(index.window.document.querySelector('a[href="' + path + '"]'), path)
    const canonical = new URL(path, urls[0]).href
    assert.ok(urls.includes(canonical), path)
    const response = await fetch(origin + path, { redirect: 'error' })
    assert.equal(response.status, 200)
    const html = new JSDOM(await response.text())
    assert.equal(html.window.document.querySelector('link[rel="canonical"]')?.href, canonical)
    html.window.close()
    report.pages.push({ code, canonical, category })
    await checkRoute(path + '/', path)
    await checkRoute(buildLocalePath(code, '/' + tool.id))
  }
  index.window.close()
}
for (const name of ['llms.txt', 'llms-full.txt']) {
  const response = await fetch(`${origin}/${name}`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^text\/plain/i)
  const bytes = new Uint8Array(await response.arrayBuffer())
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  assert.deepEqual(bytes, new Uint8Array(await readFile(`public/${name}`)), 'served text must be the generated version')
  assert.deepEqual(bytes, new Uint8Array(await readFile(`.output/public/${name}`)), 'production build must include the generated version')
  for (const { code, canonical } of report.pages) {
    if (name === 'llms-full.txt' || code === defaultLocale) assert.ok(text.includes('](' + canonical + ')'), canonical)
  }
  if (name === 'llms-full.txt') {
    const inventory = new Set([...text.matchAll(/Canonical URL: \[[^\]]*\]\((https:\/\/webify\.tools[^)]+)\)/g)].map(match => new URL(match[1]).pathname))
    assert.deepEqual([...inventory].sort(), urls.map(url => new URL(url).pathname).sort())
  }
  report.documents.push({ name, status: response.status, utf8Valid: true, bytes: bytes.length, generatedAndBuildMatch: true })
}
const robots = await fetch(`${origin}/robots.txt`)
assert.equal(robots.status, 200)
const robotsText = await robots.text()
assert.ok(robotsText.includes(`Sitemap: ${new URL('/sitemap.xml', urls[0]).href}`))
await mkdir(evidence, { recursive: true })
await writeFile(`${evidence}/sitemap-dev.xml`, xml)
await writeFile(`${evidence}/public-resources.json`, `${JSON.stringify({ ...report, robots: { status: 200, sitemapCorrect: true } }, null, 2)}\n`)
console.log(`Public resources passed: valid XML, ${urls.length} unique canonical URLs, matching UTF-8 llms sources/build, robots sitemap.`)
