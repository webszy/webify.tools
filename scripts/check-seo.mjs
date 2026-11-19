import assert from 'node:assert/strict'
import { readdir, writeFile } from 'node:fs/promises'
import { directEnglishPaths, supportedLocales } from '../app/config/locales.ts'
import { tools } from '../app/data/tools.ts'
import { toolCategories } from '../app/data/tool-categories.ts'
import { en } from '../app/i18n/en.ts'
import { lookup } from '../app/i18n/translate.ts'

// Audit rendered HTML against the catalogs, including pages omitted from sitemap.xml.
const [baseUrl = 'http://localhost:3001', siteUrl = process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000', reportPath] = process.argv.slice(2)
const catalogs = { en }
for (const { code } of supportedLocales) {
  if (code !== 'en') catalogs[code] = (await import(`../app/i18n/${code}.ts`)).messages
}

const publicPages = [
  { path: '/', title: 'home.seoTitle', description: 'home.seoDescription', branded: true, h1Parts: ['home.titleBefore', 'home.titleAccent'] },
  { path: '/privacy', title: 'legal.privacyTitle', description: 'legal.privacyDescription' },
  { path: '/terms', title: 'legal.termsTitle', description: 'legal.termsDescription' },
  { path: '/about', title: 'about.seoTitle', description: 'about.seoDescription', branded: true, h1: 'about.title' },
  { path: '/faq', title: 'faq.seoTitle', description: 'faq.seoDescription', branded: true, h1: 'faq.title' },
  { path: '/refund-policy', title: 'legal.refundTitle', description: 'legal.refundDescription', robots: 'noindex', h1: 'legal.refundHeading' },
  ...toolCategories.map(({ slug }) => ({ path: `/${slug}`, title: `categories.${slug}.name`, description: `categories.${slug}.description` })),
  ...tools.map(({ id, url, status, indexable }) => ({
    path: url, title: `tools.${id}.seoTitle`, description: `tools.${id}.seoDescription`, branded: true,
    robots: status === 'ready' && indexable ? 'index, follow' : 'noindex',
    h1: id === 'video-trimmer' ? 'pages.trimmer.heading'
      : id === 'smart-print' ? 'pages.smartPrint.heading'
        : id === 'make-picture-black-and-white' ? `tools.${id}.content.heading` : `tools.${id}.name`,
    h1Optional: status === 'coming',
  })),
]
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
  [...publicPages, ...redirects].map(page => page.path).sort(),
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
function localizedPath(code, path) { return path === '/' ? (code === 'en' ? '/' : `/${code}/`) : `/${code}${path}` }
function textContent(html) { return decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim() }
const requestOptions = () => ({ redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { accept: 'text/html' } })

const canonicalCases = supportedLocales.flatMap(locale =>
  publicPages.map(page => ({ ...page, locale, path: localizedPath(locale.code, page.path), publicPath: page.path })),
)
const shortEnglishCases = canonicalCases
  .filter(page => page.locale.code === 'en' && page.publicPath !== '/' && directEnglishPaths.includes(page.publicPath))
  .map(page => ({ ...page, path: page.publicPath, localeCookie: 'zh-cn' }))
const cases = [...canonicalCases, ...shortEnglishCases]
const failures = []
const pageResults = []
const redirectResults = []
const notFoundResults = []
let checked = 0
async function checkPage(page) {
  const response = await fetch(new URL(`${page.path}?utm_source=seo-audit`, baseUrl), {
    ...requestOptions(), headers: { accept: 'text/html', cookie: `webify-locale=${page.localeCookie ?? page.locale.code}` },
  })
  assert.equal(response.status, 200, `HTTP ${response.status}`)
  const html = await response.text()
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/)?.[1]
  assert.ok(head, 'Missing <head>')
  const meta = tags(head, 'meta')
  const links = tags(head, 'link')
  const messages = catalogs[page.locale.code]
  const title = `${lookup(messages, page.title)}${page.branded ? '' : ' | Webify.tools'}`
  const description = lookup(messages, page.description)
  const titles = [...head.matchAll(/<title>([\s\S]*?)<\/title>/g)].map(([, value]) => decode(value))
  const headings = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map(([, value]) => textContent(value))
  const h1 = textContent(page.h1Parts
    ? page.h1Parts.map(key => lookup(messages, key)).join('')
    : lookup(messages, page.h1 || page.title))
  const canonicalLinks = links.filter(tag => tag.rel === 'canonical').map(tag => tag.href)
  const languageLinks = links.filter(tag => tag.rel === 'alternate' && tag.hreflang).map(({ hreflang, href }) => ({ hreflang, href }))
  const robotsHeader = response.headers.get('x-robots-tag') || ''
  pageResults.push({
    path: page.path, status: response.status, lang: tags(html, 'html')[0]?.lang,
    title: titles, description: meta.filter(tag => tag.name === 'description').map(tag => tag.content), h1: headings,
    canonical: canonicalLinks, hreflang: languageLinks,
    robots: meta.filter(tag => tag.name === 'robots').map(tag => tag.content), xRobotsTag: robotsHeader,
  })
  assert.ok(typeof description === 'string' && description.trim(), 'Missing localized description')
  assert.deepEqual(titles, [title], 'One localized title')
  // Existing empty Coming Soon routes stay noindex; do not add visible headings for SEO.
  if (!page.h1Optional || headings.length) assert.deepEqual(headings, [h1], 'One localized H1 matching the page topic')
  if (!page.robots?.includes('noindex')) assert.doesNotMatch(robotsHeader, /\b(noindex|none)\b/i, 'Unexpected X-Robots-Tag')
  assert.equal(tags(html, 'html')[0]?.lang, page.locale.htmlLang, 'html lang')
  const canonical = new URL(localizedPath(page.locale.code, page.publicPath), siteUrl).href
  const image = new URL('/og-share.png', siteUrl).href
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
  assert.deepEqual(canonicalLinks, [canonical], 'canonical')
  const indexable = !page.robots?.includes('noindex')
  const alternates = indexable ? [
    ...supportedLocales.map(locale => ({ hreflang: locale.htmlLang, href: new URL(localizedPath(locale.code, page.publicPath), siteUrl).href })),
    { hreflang: 'x-default', href: new URL(localizedPath('en', page.publicPath), siteUrl).href },
  ] : []
  assert.deepEqual(languageLinks, alternates, 'hreflang includes only indexable language versions')
  assert.deepEqual(meta.filter(tag => tag.property === 'og:locale:alternate').map(tag => tag.content),
    indexable ? supportedLocales.filter(locale => locale.code !== page.locale.code).map(locale => locale.ogLocale) : [], 'og:locale:alternate')
  checked++
}

for (let offset = 0; offset < cases.length; offset += 4) {
  await Promise.all(cases.slice(offset, offset + 4).map(async (page) => {
    try { await checkPage(page) }
    catch (error) { failures.push(`${page.locale.code} ${page.path}: ${error.message}`) }
  }))
}

// The root homepage always serves English, including for returning visitors.
for (const { code } of supportedLocales) {
  try {
    const response = await fetch(new URL('/?utm_source=locale-audit', baseUrl), {
      ...requestOptions(), headers: { accept: 'text/html', cookie: `webify-locale=${code}` },
    })
    assert.equal(response.status, 200, 'Root homepage does not redirect')
    const html = await response.text()
    assert.equal(tags(html, 'html')[0]?.lang, 'en', 'Root homepage ignores a previous locale cookie')
    const links = tags(html, 'a').map(tag => tag.href)
    assert.ok(links.includes('/'), 'English home navigation points to root')
    assert.ok(links.includes('/en/image-tools/compress-image'), 'English tool links retain their locale prefix')
    assert.equal(links.includes('/en/'), false, 'No navigation to the old English homepage URL')
  }
  catch (error) { failures.push(`Root homepage with ${code} cookie: ${error.message}`) }
}

for (const { code } of supportedLocales) {
  const titles = pageResults.filter(page => (code === 'en' && page.path === '/') || page.path.startsWith(`/${code}/`)).flatMap(page => page.title)
  if (new Set(titles).size !== titles.length) failures.push(`${code}: Duplicate titles across distinct pages`)
}

const redirectCases = [
  ...[...publicPages, ...redirects].filter(page => !directEnglishPaths.includes(page.path)).map(({ path, target }) => ({ path, target: localizedPath('en', target || path) })),
  { path: '/en/', target: '/' },
  ...supportedLocales.flatMap(locale => redirects.map(({ path, target }) => ({ path: localizedPath(locale.code, path), target: localizedPath(locale.code, target) }))),
  ...['', ...supportedLocales.map(locale => `/${locale.code}`)].flatMap(prefix => redirects.map(({ path, target }) => ({
    path: `${prefix}${path}/`, target: `${prefix || '/en'}${target}`,
  }))),
  ...supportedLocales.flatMap(locale => publicPages.map(({ path }) => ({
    path: path === '/' ? `/${locale.code}` : `${localizedPath(locale.code, path)}/`, target: localizedPath(locale.code, path),
  }))),
  ...publicPages.filter(page => page.path !== '/').map(({ path }) => ({ path: `${path}/`, target: directEnglishPaths.includes(path) ? path : localizedPath('en', path) })),
  ...['', ...supportedLocales.map(locale => `/${locale.code}`)].flatMap(prefix => ['', '/merge-pdf', '/split-pdf', '/document-viewer'].flatMap(suffix => [
    { path: `${prefix}/pdf-tools${suffix}`, target: `${prefix || '/en'}/document-tools${suffix}` },
    { path: `${prefix}/pdf-tools${suffix}/`, target: `${prefix || '/en'}/document-tools${suffix}` },
  ])),
]
let redirectsChecked = 0
for (const { path, target } of redirectCases) {
  try {
    const requested = new URL(`${path}?utm_source=seo-audit`, baseUrl)
    const response = await fetch(requested, requestOptions())
    assert.equal(response.status, 301, 'Permanent redirect')
    const location = new URL(response.headers.get('location'), baseUrl)
    redirectResults.push({ path, status: response.status, location: `${location.pathname}${location.search}` })
    assert.equal(location.pathname, target, 'Redirect target')
    assert.equal(location.search, requested.search, 'Redirect retains query parameters')
    assert.equal(location.origin, new URL(baseUrl).origin, 'Redirect stays on the request origin')
    const destination = await fetch(location, requestOptions())
    assert.equal(destination.status, 200, 'Redirect reaches its page in one hop')
    redirectsChecked++
  }
  catch (error) { failures.push(`${path}: ${error.message}`) }
}

const missingPaths = [
  ...supportedLocales.flatMap(locale => [`/${locale.code}/image-tools/seo-audit-missing-tool`, `/${locale.code}/seo-audit-missing-category`]),
  '/fr/', '/fr/image-tools/compress-image', '/zz/video-tools', '/seo-audit-missing-page',
]
let notFoundChecked = 0
for (const path of missingPaths) {
  try {
    const response = await fetch(new URL(path, baseUrl), requestOptions())
    notFoundResults.push({ path, status: response.status })
    assert.equal(response.status, 404, 'Invalid page returns HTTP 404')
    notFoundChecked++
  }
  catch (error) { failures.push(`${path}: ${error.message}`) }
}
const imageResponse = await fetch(new URL('/pwa-512x512.png', baseUrl), { signal: AbortSignal.timeout(30000) })
assert.equal(imageResponse.status, 200, 'Sharing image is accessible')
assert.match(imageResponse.headers.get('content-type') || '', /image\/png/, 'Sharing image content type')

let sitemapChecked = 0
const sitemapResults = []
let robotsBody = ''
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
  const indexableCases = canonicalCases.filter(page => !page.robots?.includes('noindex'))
  assert.deepEqual(entries.map(entry => entry.location).sort(), indexableCases.map(page => new URL(page.path, siteUrl).href).sort(), 'Sitemap covers exactly the public indexable pages')
  for (const page of indexableCases) {
    const location = new URL(page.path, siteUrl).href
    const entry = entries.find(entry => entry.location === location)
    assert.deepEqual(entry.links, [
      ...supportedLocales.map(locale => ({ rel: 'alternate', hreflang: locale.htmlLang, href: new URL(localizedPath(locale.code, page.publicPath), siteUrl).href })),
      { rel: 'alternate', hreflang: 'x-default', href: new URL(localizedPath('en', page.publicPath), siteUrl).href },
    ], `${location} sitemap hreflang`)
    const pageResponse = await fetch(new URL(page.path, baseUrl), requestOptions())
    assert.equal(pageResponse.status, 200, `${location} sitemap URL HTTP status`)
    assert.doesNotMatch(pageResponse.headers.get('x-robots-tag') || '', /\b(noindex|none)\b/i, `${location} X-Robots-Tag`)
    const html = await pageResponse.text()
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/)?.[1] || ''
    assert.deepEqual(tags(head, 'link').filter(tag => tag.rel === 'canonical').map(tag => tag.href), [location], `${location} self canonical`)
    assert.deepEqual(tags(head, 'meta').filter(tag => tag.name === 'robots').map(tag => tag.content), ['index, follow'], `${location} is indexable`)
    sitemapResults.push({ location, status: pageResponse.status })
    sitemapChecked++
  }
  const robots = await fetch(new URL('/robots.txt', baseUrl), { signal: AbortSignal.timeout(30000) })
  assert.equal(robots.status, 200, 'robots.txt HTTP status')
  assert.match(robots.headers.get('content-type') || '', /text\/plain/, 'robots.txt content type')
  robotsBody = await robots.text()
  assert.match(robotsBody, /^User-agent: \*$/m, 'Public crawler policy')
  assert.match(robotsBody, /^Allow: \/$/m, 'Public pages and resources are crawlable')
  assert.doesNotMatch(robotsBody, /^Disallow: \/$/m, 'No full-site crawl block')
  assert.ok(robotsBody.split(/\r?\n/).includes(`Sitemap: ${new URL('/sitemap.xml', siteUrl).href}`), 'robots.txt points to the configured sitemap URL')
}
catch (error) { failures.push(`Sitemap/robots.txt: ${error.message}`) }
console.log(`SEO audit: ${checked}/${cases.length} page/language combinations and ${redirectsChecked}/${redirectCases.length} redirects passed.`)
console.log(`Sitemap audit: ${sitemapChecked} URLs checked against page canonicals, robots, and hreflang.`)
console.log(`Invalid route audit: ${notFoundChecked}/${missingPaths.length} HTTP 404 responses passed.`)
if (reportPath) {
  await writeFile(reportPath, `${JSON.stringify({
    baseUrl, siteUrl, pages: pageResults.sort((a, b) => a.path.localeCompare(b.path)), redirects: redirectResults,
    notFound: notFoundResults, sitemap: sitemapResults, sitemapChecked, robotsBody, failures,
  }, null, 2)}\n`)
}
if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
}
