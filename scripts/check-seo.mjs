import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { supportedLocales } from '../app/config/locales.ts'
import { tools } from '../app/data/tools.ts'
import { toolCategories } from '../app/data/tool-categories.ts'
import { en } from '../app/i18n/en.ts'
import { lookup } from '../app/i18n/translate.ts'

// Audit rendered HTML against the catalogs, including pages omitted from sitemap.xml.
const [baseUrl = 'http://localhost:3001', siteUrl = process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000'] = process.argv.slice(2)
const catalogs = { en }
for (const { code } of supportedLocales) {
  if (code !== 'en') catalogs[code] = (await import(`../app/i18n/${code}.ts`)).messages
}

const publicPages = [
  { path: '/', title: 'home.seoTitle', description: 'home.seoDescription', branded: true },
  { path: '/pricing', title: 'billing.pricingTitle', description: 'billing.pricingDescription' },
  { path: '/privacy', title: 'legal.privacyTitle', description: 'legal.privacyDescription', robots: 'noindex' },
  { path: '/terms', title: 'legal.termsTitle', description: 'legal.termsDescription', robots: 'noindex' },
  { path: '/refund-policy', title: 'legal.refundTitle', description: 'legal.refundDescription', robots: 'noindex' },
  ...toolCategories.map(({ slug }) => ({ path: `/${slug}`, title: `categories.${slug}.name`, description: `categories.${slug}.description` })),
  ...tools.map(({ id, url, status }) => ({
    path: url, title: `tools.${id}.seoTitle`, description: `tools.${id}.seoDescription`, branded: true,
    robots: status === 'coming' ? 'noindex' : 'index, follow',
  })),
]
const accountPages = [
  { path: '/login', title: 'nav.signIn', description: 'auth.loginDescription' },
  { path: '/dashboard', title: 'auth.dashboard', description: 'auth.dashboardDescription' },
  { path: '/dashboard/billing', title: 'billing.billingTitle', description: 'billing.billingDescription' },
  { path: '/dashboard/billing/success', title: 'billing.paymentStatus', description: 'billing.paymentDescription' },
  { path: '/dashboard/billing/cancel', title: 'billing.checkoutCanceled', description: 'billing.checkoutDescription' },
].map(page => ({ ...page, robots: 'noindex, nofollow' }))
const redirects = [
  { path: '/video-tools/extract-video-frames', target: '/video-tools/video-frame-extractor' },
  { path: '/metadata-tools/remove-metadata', target: '/privacy-tools/remove-metadata' },
]

async function pagePaths(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true })
  const paths = await Promise.all(entries.map(async (entry) => {
    if (entry.isDirectory()) return pagePaths(new URL(`${entry.name}/`, directory), `${prefix}/${entry.name}`)
    if (!entry.name.endsWith('.vue')) return []
    return [`${prefix}/${entry.name.slice(0, -4)}`.replace(/\/index$/, '') || '/']
  }))
  return paths.flat()
}
assert.deepEqual(
  (await pagePaths(new URL('../app/pages/', import.meta.url))).sort(),
  [...publicPages, ...accountPages, ...redirects].map(page => page.path).sort(),
  'Every page must be included in the SEO audit; add new routes to check-seo.mjs',
)

function decode(value) {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (_, key) => key[0] === '#'
    ? String.fromCodePoint(Number.parseInt(key.slice(key[1] === 'x' ? 2 : 1), key[1] === 'x' ? 16 : 10))
    : entities[key])
}
function tags(html, name) {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map(([tag]) => Object.fromEntries(
    [...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, decode(value)]),
  ))
}
function localizedPath(code, path) { return path === '/' ? `/${code}/` : `/${code}${path}` }

const cases = supportedLocales.flatMap(locale => [
  ...publicPages.map(page => ({ ...page, locale, path: localizedPath(locale.code, page.path), publicPath: page.path })),
  ...accountPages.map(page => ({ ...page, locale })),
])
const failures = []
let checked = 0
async function checkPage(page) {
  const response = await fetch(new URL(`${page.path}?utm_source=seo-audit`, baseUrl), {
    redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { cookie: `webify-locale=${page.locale.code}` },
  })
  assert.equal(response.status, 200, `HTTP ${response.status}. Account routes require configured auth or NUXT_PUBLIC_CLERK_CONFIGURED=true on a local audit server.`)
  const html = await response.text()
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/)?.[1]
  assert.ok(head, 'Missing <head>')
  const meta = tags(head, 'meta')
  const links = tags(head, 'link')
  const messages = catalogs[page.locale.code]
  const title = `${lookup(messages, page.title)}${page.branded ? '' : ' | Webify.tools'}`
  const description = lookup(messages, page.description)
  assert.ok(typeof description === 'string' && description.trim(), 'Missing localized description')
  assert.equal(decode(head.match(/<title>([\s\S]*?)<\/title>/)?.[1] || ''), title, 'title')
  assert.equal(tags(html, 'html')[0]?.lang, page.locale.htmlLang, 'html lang')
  const canonical = new URL(page.path, siteUrl).href
  const image = new URL('/pwa-512x512.png', siteUrl).href
  const expectedMeta = {
    description, robots: page.robots || 'index, follow',
    'og:title': title, 'og:description': description, 'og:type': 'website', 'og:site_name': 'Webify.tools',
    'og:url': canonical, 'og:locale': page.locale.ogLocale, 'og:image': image, 'og:image:type': 'image/png',
    'og:image:width': '512', 'og:image:height': '512', 'og:image:alt': 'Webify.tools',
    'twitter:card': 'summary', 'twitter:title': title, 'twitter:description': description,
    'twitter:image': image, 'twitter:image:alt': 'Webify.tools',
  }
  for (const [key, value] of Object.entries(expectedMeta)) {
    assert.deepEqual(meta.filter(tag => (key.startsWith('og:') ? tag.property : tag.name) === key).map(tag => tag.content), [value], key)
  }
  assert.deepEqual(links.filter(tag => tag.rel === 'canonical').map(tag => tag.href), [canonical], 'canonical')
  const alternates = page.publicPath ? [
    ...supportedLocales.map(locale => ({ hreflang: locale.htmlLang, href: new URL(localizedPath(locale.code, page.publicPath), siteUrl).href })),
    { hreflang: 'x-default', href: new URL(localizedPath('en', page.publicPath), siteUrl).href },
  ] : []
  assert.deepEqual(links.filter(tag => tag.rel === 'alternate' && tag.hreflang).map(({ hreflang, href }) => ({ hreflang, href })), alternates, 'hreflang')
  assert.deepEqual(meta.filter(tag => tag.property === 'og:locale:alternate').map(tag => tag.content),
    page.publicPath ? supportedLocales.filter(locale => locale.code !== page.locale.code).map(locale => locale.ogLocale) : [], 'og:locale:alternate')
  checked++
}

for (let offset = 0; offset < cases.length; offset += 4) {
  await Promise.all(cases.slice(offset, offset + 4).map(async (page) => {
    try { await checkPage(page) }
    catch (error) { failures.push(`${page.locale.code} ${page.path}: ${error.message}`) }
  }))
}

const redirectCases = [
  ...[...publicPages, ...redirects].map(({ path }) => ({ path, target: localizedPath('en', path) })),
  ...supportedLocales.flatMap(locale => redirects.map(({ path, target }) => ({ path: localizedPath(locale.code, path), target: localizedPath(locale.code, target) }))),
]
let redirectsChecked = 0
for (const { path, target } of redirectCases) {
  try {
    const response = await fetch(new URL(path, baseUrl), { redirect: 'manual', signal: AbortSignal.timeout(30000) })
    assert.equal(response.status, 301, 'Permanent redirect')
    assert.equal(new URL(response.headers.get('location'), baseUrl).pathname, target, 'Redirect target')
    redirectsChecked++
  }
  catch (error) { failures.push(`${path}: ${error.message}`) }
}
const imageResponse = await fetch(new URL('/pwa-512x512.png', baseUrl), { signal: AbortSignal.timeout(30000) })
assert.equal(imageResponse.status, 200, 'Sharing image is accessible')
assert.match(imageResponse.headers.get('content-type') || '', /image\/png/, 'Sharing image content type')

let sitemapChecked = 0
try {
  const response = await fetch(new URL('/sitemap.xml', baseUrl), { signal: AbortSignal.timeout(30000) })
  assert.equal(response.status, 200, 'Sitemap HTTP status')
  assert.match(response.headers.get('content-type') || '', /application\/xml/, 'Sitemap content type')
  const xml = await response.text()
  const root = tags(xml, 'urlset')[0]
  assert.equal(root?.xmlns, 'http://www.sitemaps.org/schemas/sitemap/0.9', 'Sitemap namespace')
  assert.equal(root?.['xmlns:xhtml'], 'http://www.w3.org/1999/xhtml', 'Sitemap hreflang namespace')
  const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, entry]) => ({
    location: decode(entry.match(/<loc>([^<]+)<\/loc>/)?.[1] || ''), links: tags(entry, 'xhtml:link'),
  }))
  const indexableCases = cases.filter(page => page.publicPath && !page.robots?.includes('noindex'))
  assert.deepEqual(entries.map(entry => entry.location).sort(), indexableCases.map(page => new URL(page.path, siteUrl).href).sort(), 'Sitemap covers exactly the public indexable pages')
  for (const page of indexableCases) {
    const location = new URL(page.path, siteUrl).href
    const entry = entries.find(entry => entry.location === location)
    assert.deepEqual(entry.links, [
      ...supportedLocales.map(locale => ({ rel: 'alternate', hreflang: locale.htmlLang, href: new URL(localizedPath(locale.code, page.publicPath), siteUrl).href })),
      { rel: 'alternate', hreflang: 'x-default', href: new URL(localizedPath('en', page.publicPath), siteUrl).href },
    ], `${location} sitemap hreflang`)
    sitemapChecked++
  }
  const robots = await fetch(new URL('/robots.txt', baseUrl), { signal: AbortSignal.timeout(30000) })
  assert.equal(robots.status, 200, 'robots.txt HTTP status')
  assert.match(robots.headers.get('content-type') || '', /text\/plain/, 'robots.txt content type')
  assert.ok((await robots.text()).split(/\r?\n/).includes(`Sitemap: ${new URL('/sitemap.xml', siteUrl).href}`), 'robots.txt points to the configured sitemap URL')
}
catch (error) { failures.push(`Sitemap/robots.txt: ${error.message}`) }
console.log(`SEO audit: ${checked}/${cases.length} page/language combinations and ${redirectsChecked}/${redirectCases.length} redirects passed.`)
console.log(`Sitemap audit: ${sitemapChecked} URLs checked against page canonicals, robots, and hreflang.`)
if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
}
