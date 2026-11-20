import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { supportedLocales } from '../app/config/locales.ts'
import { siteConfig } from '../app/config/siteConfig.ts'
import { tools } from '../app/data/tools.ts'
import { toolCategories } from '../app/data/tool-categories.ts'
import { en } from '../app/i18n/en.ts'

// Read SSR HTML before any upload or interaction. Also run check:seo for Phase 2A regressions.
const [baseUrl = 'http://localhost:3001', siteUrl = 'http://localhost:3000', reportPath] = process.argv.slice(2)
const catalogs = { en }
for (const { code } of supportedLocales) {
  if (code !== 'en') catalogs[code] = (await import(`../app/i18n/${code}.ts`)).messages
}
const pages = [
  '/', '/about', '/privacy', '/terms', '/refund-policy',
  ...toolCategories.map(category => `/${category.slug}`), ...tools.map(tool => tool.url),
]
function decode(value) {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (_, key) => key[0] === '#'
    ? String.fromCodePoint(Number.parseInt(key.slice(key[1]?.toLowerCase() === 'x' ? 2 : 1), key[1]?.toLowerCase() === 'x' ? 16 : 10))
    : entities[key])
}
function textContent(html) { return decode(html.replace(/<!--[\s\S]*?-->|<[^>]*>/g, '')).replace(/\s+/g, ' ').trim() }
function attrs(tag) { return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, decode(value)])) }
function localizedPath(code, path) { return path === '/' ? (code === 'en' ? '/' : `/${code}/`) : `/${code}${path}` }

const results = []
async function check(locale, path) {
  const localized = localizedPath(locale.code, path)
  const url = new URL(localized, siteUrl).href
  const response = await fetch(new URL(`${localized}?utm_source=geo-audit`, baseUrl), {
    redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'OAI-SearchBot' },
  })
  assert.equal(response.status, 200, `HTTP ${response.status}`)
  const html = await response.text()
  const messages = catalogs[locale.code]
  const nodes = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attributes]) => attrs(attributes).type === 'application/ld+json')
    .map(([, , json]) => JSON.parse(json))
  const identities = nodes.map(node => node['@id'])
  assert.equal(new Set(identities).size, nodes.length, 'No repeated JSON-LD entities')
  for (const node of nodes) {
    assert.equal(node['@context'], 'https://schema.org')
    assert.ok(node['@id'], 'Stable entity ID')
    for (const key of ['aggregateRating', 'review', 'datePublished', 'dateModified', 'offers', 'potentialAction']) {
      assert.equal(node[key], undefined, `No unverified ${key}`)
    }
  }
  const website = nodes.filter(node => node['@type'] === 'WebSite')
  assert.equal(website.length, path === '/' ? 1 : 0, 'WebSite only on home')
  if (website.length) {
    assert.equal(website[0].name, siteConfig.name)
    assert.equal(website[0].description, messages.home.seoDescription)
    assert.equal(website[0]['@id'], `${new URL('/', siteUrl).href}#website`)
    assert.deepEqual(website[0].inLanguage, supportedLocales.map(item => item.htmlLang))
  }
  const tool = tools.find(item => item.url === path)
  const apps = nodes.filter(node => node['@type'] === 'WebApplication')
  assert.equal(apps.length, tool?.status === 'ready' ? 1 : 0, 'Only ready tools have WebApplication')
  if (apps.length) {
    const copy = messages.tools[tool.id]
    assert.equal(apps[0].name, copy.name)
    assert.equal(apps[0].description, copy.description)
    assert.equal(apps[0].url, url)
    assert.equal(apps[0].inLanguage, locale.htmlLang)
    assert.ok(textContent(html).includes(copy.name), 'Tool name in ordinary HTML')
    assert.ok(textContent(html).includes(copy.description), 'Purpose in ordinary HTML')
    const section = html.match(/<section\b[^>]*class="tool-facts"[^>]*>([\s\S]*?)<\/section>/)?.[1]
    assert.ok(section, 'Tool facts visible before choosing a file')
    const visible = textContent(section)
    for (const value of Object.values(copy.facts)) assert.ok(visible.includes(value.replace(/\s+/g, ' ')), 'Localized fact in HTML')
    assert.ok(visible.includes(messages.toolFacts.localProcessing), 'Local processing and load requirements')
    if (tool.id === 'face-blur') {
      const section = html.match(/<div\b[^>]*class="face-guide"[^>]*>([\s\S]*?)<\/ul>\s*<\/section>/)?.[1]
      assert.ok(section, 'Face Blur guide and FAQ are rendered before image selection')
      const visible = textContent(section)
      const { content } = copy
      for (const value of [content.methodBody, content.stylesBody, ...Object.values(content.steps), ...Object.values(content.faq).flatMap(({ question, answer }) => [question, answer])]) {
        assert.ok(visible.includes(value), 'Localized Face Blur guidance in HTML')
      }
    }
  }
  if (tool?.status === 'coming') {
    assert.match(html, /<meta[^>]*name="robots"[^>]*content="noindex"/, 'Placeholders stay noindex')
    if (tool.uiPreview) {
      assert.equal(tool.indexable, false, 'UI previews stay outside the index')
      assert.ok(textContent(html).includes(messages.tools[tool.id].badge), 'UI preview is explicitly labeled')
      assert.ok(textContent(html).includes(messages.tools[tool.id].description), 'Actual preview capabilities are visible')
    }
    else if (tool.id === 'document-metadata-remover') {
      assert.equal(tool.indexable, false, 'Document metadata tool awaits format and browser acceptance')
      assert.match(html, /data-metadata-validation/, 'Pending acceptance notice is visible')
      assert.ok(textContent(html).includes(messages.pages.documentMetadata.validationPending), 'Pending acceptance notice is localized')
    }
    else assert.doesNotMatch(html, /<input[^>]*type="file"/, 'Placeholders cannot accept files')
    assert.doesNotMatch(html, /class="tool-facts"/, 'Placeholders have no active tool facts')
  }
  const webpage = nodes.filter(node => node['@type'] === 'WebPage')
  assert.equal(webpage.length, path === '/about' ? 1 : 0, 'About page entity')
  if (webpage.length) {
    assert.equal(webpage[0].name, messages.about.title)
    assert.equal(webpage[0].inLanguage, locale.htmlLang)
    assert.equal(webpage[0].url, url)
  }
  const navigation = [...html.matchAll(/<nav\b([^>]*)>([\s\S]*?)<\/nav>/g)]
    .find(([, attributes]) => attrs(attributes)['aria-label'] === messages.common.breadcrumb)
  const breadcrumbs = nodes.filter(node => node['@type'] === 'BreadcrumbList')
  assert.equal(breadcrumbs.length, navigation ? 1 : 0, 'One BreadcrumbList for visible navigation')
  if (navigation) {
    const linked = [...navigation[2].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, content]) => ({
      name: textContent(content), item: new URL(attrs(attributes).href, siteUrl).href,
    }))
    const current = navigation[2].match(/<(?:span|li)\b[^>]*aria-current="page"[^>]*>([\s\S]*?)<\/(?:span|li)>/)
    assert.ok(current, 'Visible current breadcrumb')
    const visible = [...linked, { name: textContent(current[1]), item: url }]
    assert.deepEqual(breadcrumbs[0].itemListElement.map(({ name, item, position }) => ({ name, item, position })),
      visible.map((item, index) => ({ ...item, position: index + 1 })), 'Schema matches visible hierarchy, names and localized URLs')
  }
  if (['/about', '/privacy', '/terms'].includes(path)) {
    assert.ok(html.includes(`mailto:${siteConfig.contact.email}`), 'Configured email is published')
  }
  return { locale: locale.code, path: localized, schemas: nodes.map(node => node['@type']), status: 'passed' }
}
const cases = supportedLocales.flatMap(locale => pages.map(path => ({ locale, path })))
for (let offset = 0; offset < cases.length; offset += 4) {
  await Promise.all(cases.slice(offset, offset + 4).map(async ({ locale, path }) => {
    try { results.push(await check(locale, path)) }
    catch (error) { results.push({ locale: locale.code, path: localizedPath(locale.code, path), status: 'failed', error: error.message }) }
  }))
}
const robots = await fetch(new URL('/robots.txt', baseUrl), { signal: AbortSignal.timeout(30000) })
assert.equal(robots.status, 200)
assert.match(await robots.text(), /User-agent: \*\s+Allow: \/\s/)
const failed = results.filter(result => result.status === 'failed')
console.log(`GEO audit: ${results.length - failed.length}/${cases.length} rendered page/language cases passed; ${tools.filter(tool => tool.status === 'ready').length * supportedLocales.length} ready tool fact blocks checked.`)
if (reportPath) await writeFile(reportPath, `${JSON.stringify({ baseUrl, siteUrl, results }, null, 2)}\n`)
if (failed.length) {
  console.error(failed.map(result => `${result.path}: ${result.error}`).join('\n'))
  process.exitCode = 1
}
