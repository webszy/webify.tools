import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { JSDOM } from 'jsdom'

const origin = process.argv[2] ?? 'http://localhost:3001'
const canonical = process.argv[3] ?? 'http://localhost:3000'
const evidence = resolve(process.argv[4] ?? 'docs/audits/video-trimmer-2026-11-01')
const report = { origin, canonical, assets: [], tools: [], sitemapCount: 0 }
const sitemap = await fetch(`${origin}/sitemap.xml`)
assert.equal(sitemap.status, 200)
const xml = await sitemap.text()
const document = new JSDOM(xml, { contentType: 'application/xml' }).window.document
assert.equal(document.querySelector('parsererror'), null)
const urls = [...document.querySelectorAll('url > loc')].map(node => node.textContent)
assert.equal(new Set(urls).size, urls.length)
report.sitemapCount = urls.length
await writeFile(resolve(evidence, 'sitemap-dev.xml'), xml)
for (const locale of ['en', 'zh-cn', 'zh-tw', 'ja', 'es']) {
  const path = `/${locale}/video-trimmer`
  assert.ok(urls.includes(canonical + path))
  const response = await fetch(origin + path, { redirect: 'manual' })
  assert.equal(response.status, 200)
  const html = await response.text()
  const page = new JSDOM(html).window.document
  assert.equal(page.querySelector('link[rel=canonical]')?.getAttribute('href'), canonical + path)
  assert.equal(page.querySelector('meta[name=robots]')?.getAttribute('content'), 'index, follow')
  assert.equal(page.querySelectorAll('link[rel=alternate][hreflang]').length, 6)
  assert.equal(page.querySelectorAll('.trimmer-content h3').length, 7)
  report.tools.push({ path, status: response.status, faq: 7, canonical: canonical + path })
}
const full = await readFile('public/llms-full.txt', 'utf8')
const inventory = [...full.matchAll(/^- Canonical URL: \[[^\]]+\]\(([^)]+)\)/gm)].map(match => new URL(match[1]).pathname)
assert.deepEqual([...inventory].sort(), urls.map(url => new URL(url).pathname).sort())
for (const name of ['llms.txt', 'llms-full.txt']) {
  const response = await fetch(`${origin}/${name}`)
  assert.equal(response.status, 200)
  const text = new TextDecoder('utf-8', { fatal: true }).decode(await response.arrayBuffer())
  assert.equal(text, await readFile(`public/${name}`, 'utf8'))
  assert.match(response.headers.get('content-type'), /text\/plain/)
  assert.match(text, /https:\/\/webify.tools\/en\/video-trimmer/)
  report.assets.push({ path: `/${name}`, status: 200, utf8: true, current: true, contentType: response.headers.get('content-type') })
}
const robots = await fetch(`${origin}/robots.txt`)
assert.equal(robots.status, 200)
assert.ok((await robots.text()).includes(`Sitemap: ${canonical}/sitemap.xml`))
report.robots = true
report.inventoryMatchesSitemap = true
report.passed = true
await writeFile(resolve(evidence, 'discovery.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
