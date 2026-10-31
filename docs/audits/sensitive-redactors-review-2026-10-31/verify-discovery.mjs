import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { supportedLocales } from '../../../app/config/locales.ts'
import { tools } from '../../../app/data/tools.ts'
import { toolCategories } from '../../../app/data/tool-categories.ts'
import { getSitemapPaths } from '../../../server/utils/sitemap.ts'
import { buildLocalePath } from '../../../app/utils/locale.ts'

const origin = process.argv[2] ?? 'http://localhost:3001'
const site = 'https://webify.tools'
const report = { origin, site, sitemap: {}, robots: {}, resources: [], discovery: [] }
async function request(path) {
  const response = await fetch(new URL(path, origin), { redirect: 'manual', signal: AbortSignal.timeout(30000) })
  assert.equal(response.status, 200, path)
  return response
}
const sitemapResponse = await request('/sitemap.xml')
const sitemap = new JSDOM(await sitemapResponse.text(), { contentType: 'application/xml' })
const urls = [...sitemap.window.document.getElementsByTagNameNS('http://www.sitemaps.org/schemas/sitemap/0.9', 'loc')].map(node => node.textContent)
sitemap.window.close()
assert.equal(new Set(urls).size, urls.length)
const expected = getSitemapPaths(toolCategories, tools, supportedLocales.map(locale => locale.code)).map(path => new URL(path, site).href)
assert.deepEqual([...urls].sort(), [...expected].sort())
const full = await readFile(new URL('../../../public/llms-full.txt', import.meta.url), 'utf8')
const inventory = [...full.matchAll(/^- Canonical URL: \[([^\]]+)\]\([^\n]+\)/gm)].map(match => match[1])
assert.equal(new Set(inventory).size, inventory.length)
assert.deepEqual([...inventory].sort(), [...urls].sort())
const localizedToolUrls = urls.filter(url => /\/privacy-tools\/sensitive-(?:text|file)-redactor$/.test(url))
assert.equal(localizedToolUrls.length, supportedLocales.length * 2)
report.sitemap = { status: 200, validXml: true, urls: urls.length, unique: true, registryMatch: true, llmsCanonicalInventoryMatch: true, localizedToolUrls }

const robots = await request('/robots.txt')
assert.match(await robots.text(), /^Sitemap: https:\/\/webify\.tools\/sitemap\.xml$/m)
report.robots = { status: 200, sitemapCorrect: true }
for (const name of ['llms.txt', 'llms-full.txt']) {
  const response = await request(`/${name}`)
  assert.match(response.headers.get('content-type'), /^text\/plain;\s*charset=utf-8$/i)
  const bytes = new Uint8Array(await response.arrayBuffer())
  new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  assert.deepEqual(bytes, new Uint8Array(await readFile(new URL(`../../../public/${name}`, import.meta.url))))
  assert.deepEqual(bytes, new Uint8Array(await readFile(new URL(`../../../.output/public/${name}`, import.meta.url))))
  report.resources.push({ path: `/${name}`, status: 200, contentType: response.headers.get('content-type'), bytes: bytes.length, utf8: true, sourceAndBuildByteEqual: true })
}
const concise = await readFile(new URL('../../../public/llms.txt', import.meta.url), 'utf8')
const links = [...new Set([...concise.matchAll(/\]\((https:\/\/webify\.tools[^)]+)\)/g)].map(match => match[1]))]
for (const url of links) assert.ok(urls.includes(url) || [`${site}/llms-full.txt`, `${site}/sitemap.xml`].includes(url), url)
report.llmsIndex = { links: links.length, allTargetsInValidatedInventoryOrRequestedResources: true }

for (const { code } of supportedLocales) {
  const toolPaths = ['text', 'file'].map(kind => buildLocalePath(code, `/privacy-tools/sensitive-${kind}-redactor`))
  for (const path of [buildLocalePath(code, '/'), buildLocalePath(code, '/privacy-tools')]) {
    const response = await request(path)
    const dom = new JSDOM(await response.text())
    const hrefs = [...dom.window.document.querySelectorAll('a[href]')].map(link => link.getAttribute('href'))
    for (const toolPath of toolPaths) assert.ok(hrefs.includes(toolPath), `${path} must link to ${toolPath}`)
    dom.window.close()
    report.discovery.push({ path, status: 200, toolLinks: toolPaths })
  }
}
await writeFile(new URL('./discovery-report.json', import.meta.url), JSON.stringify(report, null, 2) + '\n')
console.log(`PASS sitemap XML, ${urls.length} canonical URLs, exact llms inventory, UTF-8 HTTP delivery, ${links.length} index links and all localized home/category entries`)
