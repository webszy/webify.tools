import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'

const origin = process.argv[2] ?? 'http://127.0.0.1:3001'
const evidence = process.argv[3] ?? 'docs/audits/video-loudness-2026-10-29'
const xmlResponse = await fetch(`${origin}/sitemap.xml`)
assert.equal(xmlResponse.status, 200)
const xml = await xmlResponse.text()
const dom = new JSDOM(xml, { contentType: 'application/xml' })
const urls = [...dom.window.document.getElementsByTagName('loc')].map(element => element.textContent)
dom.window.close()
assert.equal(new Set(urls).size, urls.length)
for (const locale of ['en', 'zh-cn', 'zh-tw', 'ja', 'es']) {
  for (const mode of ['increase', 'decrease']) assert.ok(urls.some(url => new URL(url).pathname === `/${locale}/${mode}-video-volume`))
}
const report = { sitemap: { status: xmlResponse.status, urls: urls.length, xmlValid: true }, documents: [] }
for (const name of ['llms.txt', 'llms-full.txt']) {
  const response = await fetch(`${origin}/${name}`)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /^text\/plain/i)
  const bytes = new Uint8Array(await response.arrayBuffer())
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  assert.deepEqual(bytes, new Uint8Array(await readFile(`public/${name}`)), 'served text must be the generated version')
  assert.deepEqual(bytes, new Uint8Array(await readFile(`.output/public/${name}`)), 'production build must include the generated version')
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
await writeFile(`${evidence}/sitemap-dev.xml`, xml)
await writeFile(`${evidence}/public-resources.json`, `${JSON.stringify({ ...report, robots: { status: 200, sitemapCorrect: true } }, null, 2)}\n`)
console.log(`Public resources passed: valid XML, ${urls.length} unique canonical URLs, matching UTF-8 llms sources/build, robots sitemap.`)
