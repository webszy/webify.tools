import assert from 'node:assert/strict'
import { readdir, writeFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { directEnglishPaths, supportedLocales } from '../app/config/locales.ts'
import { tools } from '../app/data/tools.ts'
import { toolCategories } from '../app/data/tool-categories.ts'
import { en } from '../app/i18n/en.ts'
import { lookup } from '../app/i18n/translate.ts'
import { legacyToolRedirects as redirects } from '../app/utils/legacy-document-redirects.ts'
import { checkToolInstructions } from './lib/tool-editorial.mjs'

// Audit rendered HTML against the catalogs, including pages omitted from sitemap.xml.
const [baseUrl = 'http://localhost:3001', siteUrl = process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000', reportPath] = process.argv.slice(2)
assert.match(new URL(siteUrl).protocol, /^https?:$/, 'Canonical origin uses HTTP or HTTPS')
const shareImagePath = '/og-share.png'
const catalogs = { en }
for (const { code } of supportedLocales) {
  if (code !== 'en') catalogs[code] = (await import(`../app/i18n/${code}.ts`)).messages
}

const publicPages = [
  { path: '/', title: 'home.seoTitle', description: 'home.seoDescription', branded: true, h1Parts: ['home.titleBefore', 'home.titleAccent'], bodyCopy: 'home.subtitle' },
  { path: '/privacy', title: 'legal.privacyTitle', description: 'legal.privacyDescription' },
  { path: '/terms', title: 'legal.termsTitle', description: 'legal.termsDescription' },
  { path: '/about', title: 'about.seoTitle', description: 'about.seoDescription', branded: true, h1: 'about.title', bodyCopy: 'about.lead' },
  { path: '/faq', title: 'faq.seoTitle', description: 'faq.seoDescription', branded: true, h1: 'faq.title', bodyCopy: 'faq.lead' },
  { path: '/changelog', title: 'changelog.seoTitle', description: 'changelog.seoDescription', branded: true, h1: 'changelog.title', bodyCopy: 'changelog.lead' },
  { path: '/mcp', title: 'mcp.seoTitle', description: 'mcp.seoDescription', branded: true, h1: 'mcp.title', bodyCopy: 'mcp.lead' },
  { path: '/refund-policy', title: 'legal.refundTitle', description: 'legal.refundDescription', robots: 'noindex', h1: 'legal.refundHeading' },
  ...toolCategories.map(({ slug }) => ({
    path: `/${slug}`, title: `categories.${slug}.name`, description: `categories.${slug}.description`, bodyCopy: `categories.${slug}.description`,
  })),
  ...tools.map(({ id, url, status, indexable }) => ({
    path: url, title: `tools.${id}.seoTitle`, description: `tools.${id}.seoDescription`, branded: true,
    robots: status === 'ready' && indexable ? 'index, follow' : 'noindex',
    h1: id === 'video-trimmer' ? 'pages.trimmer.heading'
      : id === 'smart-print' ? 'pages.smartPrint.heading'
        : id === 'sprite-normal-map-generator' ? 'pages.spriteNormals.heading'
          : ['make-picture-black-and-white', 'face-blur', 'favicon-generator', 'qr-generator', 'markdown-to-html', 'svg-animation-presets', 'pdf-to-image', 'image-to-pdf', 'palette-extractor'].includes(id) ? `tools.${id}.content.heading` : `tools.${id}.name`,
    h1Optional: status === 'coming',
    tool: status === 'ready' ? tools.find(item => item.id === id) : undefined,
  })),
]
const faqSections = Object.entries(en.faq).filter(([, value]) => typeof value === 'object' && 'title' in value)
const redirectPageFiles = ['/video-tools/extract-video-frames', '/metadata-tools/remove-metadata']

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
  [...publicPages.map(page => page.path), ...redirectPageFiles].sort(),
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
function normalizeText(text) { return text.replace(/\s+/g, ' ').trim() }
const requestOptions = () => ({ redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { accept: 'text/html' } })

function ssrText(element) {
  if (!element || element.closest('[hidden], [aria-hidden="true"], noscript')) return ''
  const copy = element.cloneNode(true)
  copy.querySelectorAll('[hidden], [aria-hidden="true"], svg, script, style, template, noscript').forEach(child => child.remove())
  return normalizeText(copy.textContent)
}

function checkFaq(main, messages) {
  const sections = [...main.querySelectorAll('.faq-section')]
  assert.equal(sections.length, faqSections.length, 'All FAQ sections are rendered by SSR')
  let questionsChecked = 0
  for (const [index, [sectionId, entries]] of faqSections.entries()) {
    const section = sections[index]
    assert.equal(ssrText(section.querySelector('h2')), normalizeText(lookup(messages, `faq.${sectionId}.title`)), 'Localized FAQ section heading')
    const headings = [...section.querySelectorAll('h3')]
    const items = Object.keys(entries).filter(key => key !== 'title')
    assert.equal(headings.length, items.length, `All ${sectionId} FAQ headings are rendered by SSR`)
    for (const [itemIndex, itemId] of items.entries()) {
      const key = `faq.${sectionId}.${itemId}`
      const heading = headings[itemIndex]
      const button = heading.querySelector('button')
      const question = normalizeText(lookup(messages, `${key}.question`))
      assert.ok(question, `${key} has a localized question`)
      assert.equal(ssrText(heading), question, `${key} question is in the SSR heading`)
      assert.equal(ssrText(button), question, `${key} question labels the accordion button`)
      const answerId = button.getAttribute('aria-controls')
      const answer = main.getRootNode().getElementById(answerId)
      assert.equal(button.getAttribute('aria-expanded'), 'false', `${key} starts collapsed`)
      assert.ok(answer?.hidden && section.contains(answer), `${key} has a collapsed answer panel in SSR`)
      const paragraphs = lookup(messages, `${key}.answer`).split('\n\n').map(normalizeText)
      assert.ok(paragraphs.every(Boolean), `${key} has a localized answer`)
      assert.deepEqual([...answer.querySelectorAll('p')].map(paragraph => normalizeText(paragraph.textContent)), paragraphs, `${key} answer is in SSR`)
      questionsChecked++
    }
  }
  return questionsChecked
}

function sitemapEntries(xml) {
  const sitemapNamespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
  const htmlNamespace = 'http://www.w3.org/1999/xhtml'
  const dom = new JSDOM(xml, { contentType: 'application/xml' })
  try {
    const root = dom.window.document.documentElement
    assert.equal(root.localName, 'urlset', 'Sitemap root element')
    assert.equal(root.namespaceURI, sitemapNamespace, 'Sitemap namespace')
    const entries = new Map()
    for (const url of root.children) {
      assert.equal(url.localName, 'url', 'Sitemap URL element')
      assert.equal(url.namespaceURI, sitemapNamespace, 'Sitemap URL namespace')
      const locations = url.getElementsByTagNameNS(sitemapNamespace, 'loc')
      assert.equal(locations.length, 1, 'Each sitemap entry has one loc')
      const location = locations[0].textContent.trim()
      assert.ok(!entries.has(location), `Duplicate sitemap URL: ${location}`)
      const links = [...url.getElementsByTagNameNS(htmlNamespace, 'link')].map(link => ({
        rel: link.getAttribute('rel'), hreflang: link.getAttribute('hreflang'), href: link.getAttribute('href'),
      }))
      entries.set(location, links)
    }
    return entries
  } finally {
    dom.window.close()
  }
}

function checkCrawlerGroups(robots) {
  const groups = []
  let group
  for (const [, directive, data] of robots.matchAll(/^[\t ]*(user-agent|allow|disallow)[\t ]*:[\t ]*([^#\r\n]*)/gim)) {
    const field = directive.toLowerCase()
    const value = data.trim()
    if (field === 'user-agent') {
      if (!group || group.rules.length) {
        group = { agents: [], rules: [] }
        groups.push(group)
      }
      group.agents.push(value.toLowerCase())
    } else if (group) {
      group.rules.push({ field, value })
    }
  }
  assert.ok(groups.some(group => group.agents.includes('*') && group.rules.some(rule => rule.field === 'allow' && rule.value === '/')), 'Wildcard group allows public paths')
  const publicAgents = ['*', 'googlebot', 'mediapartners-google']
  for (const group of groups.filter(group => group.agents.some(agent => publicAgents.includes(agent)))) {
    assert.ok(group.rules.every(rule => rule.field !== 'disallow' || !['/', '/*', '/*$'].includes(rule.value)),
      `No full-site crawl block for ${group.agents.join(', ')}`)
  }
}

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
  assert.match(response.headers.get('content-type') || '', /\btext\/html\b/i, 'Page returns HTML')
  const html = await response.text()
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/)?.[1]
  assert.ok(head, 'Missing <head>')
  const meta = tags(head, 'meta')
  const links = tags(head, 'link')
  const messages = catalogs[page.locale.code]
  const title = `${lookup(messages, page.title)}${page.branded ? '' : ' | Webify.tools'}`
  const description = lookup(messages, page.description)
  const titles = [...head.matchAll(/<title>([\s\S]*?)<\/title>/g)].map(([, value]) => decode(value))
  const body = JSDOM.fragment(html)
  const main = body.querySelector('main')
  assert.ok(main, 'Missing SSR <main>')
  const h1Elements = [...body.querySelectorAll('h1')]
  const headings = h1Elements.map(ssrText)
  const h1 = normalizeText(page.h1Parts
    ? page.h1Parts.map(key => lookup(messages, key)).join('')
    : lookup(messages, page.h1 || page.title))
  const outline = [...main.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(element => ({
    level: Number(element.tagName[1]),
    text: ssrText(element),
  }))
  const canonicalLinks = links.filter(tag => tag.rel === 'canonical').map(tag => tag.href)
  const languageLinks = links.filter(tag => tag.rel === 'alternate' && tag.hreflang).map(({ hreflang, href }) => ({ hreflang, href }))
  const robotsHeader = response.headers.get('x-robots-tag') || ''
  const result = {
    path: page.path, status: response.status, lang: tags(html, 'html')[0]?.lang,
    title: titles, description: meta.filter(tag => tag.name === 'description').map(tag => tag.content), h1: headings,
    canonical: canonicalLinks, hreflang: languageLinks,
    robots: meta.filter(tag => tag.name === 'robots').map(tag => tag.content), xRobotsTag: robotsHeader,
    outline,
  }
  pageResults.push(result)
  assert.ok(typeof description === 'string' && description.trim(), 'Missing localized description')
  assert.deepEqual(titles, [title], 'One localized title')
  // Existing empty Coming Soon routes stay noindex; do not add visible headings for SEO.
  if (!page.h1Optional || headings.length) {
    assert.deepEqual(headings, [h1], 'One localized H1 matching the page topic')
    assert.ok(main.contains(h1Elements[0]), 'Primary H1 is rendered in <main>')
  }
  for (const [index, heading] of outline.entries()) {
    assert.ok(heading.text, `Empty H${heading.level} in SSR`)
    assert.ok(heading.level <= (outline[index - 1]?.level ?? 0) + 1, `Skipped heading level before H${heading.level}: ${heading.text}`)
  }
  if (page.bodyCopy) {
    const copy = normalizeText(lookup(messages, page.bodyCopy))
    assert.ok(copy && ssrText(main).includes(copy), 'Localized body copy is in SSR <main>')
  }
  if (page.tool) checkToolInstructions(main, page.tool, messages, page.locale.code)
  if (page.tool?.id === 'compress-image' || page.tool?.id === 'compress-image-to-target-size') {
    const steps = Object.values(messages.tools[page.tool.id].content.steps).map(normalizeText)
    const rendered = [...main.querySelectorAll('.compress-content ol li')].map(ssrText)
    assert.deepEqual(rendered, steps, 'Localized compression steps are in SSR <main>')
  }
  if (page.publicPath === '/faq') result.faqQuestions = checkFaq(main, messages)
  const indexable = !page.robots?.includes('noindex')
  if (indexable) {
    assert.doesNotMatch(robotsHeader, /\b(noindex|none)\b/i, 'Unexpected X-Robots-Tag')
    assert.doesNotMatch(meta.filter(tag => tag.name?.toLowerCase() === 'googlebot').map(tag => tag.content).join(','), /\b(noindex|none)\b/i, 'Unexpected Googlebot noindex')
  }
  assert.equal(tags(html, 'html')[0]?.lang, page.locale.htmlLang, 'html lang')
  const canonical = new URL(localizedPath(page.locale.code, page.publicPath), siteUrl).href
  const image = new URL(shareImagePath, siteUrl).href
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
  const localized = pageResults.filter(page => (code === 'en' && page.path === '/') || page.path.startsWith(`/${code}/`))
  const titles = localized.flatMap(page => page.title)
  if (new Set(titles).size !== titles.length) failures.push(`${code}: Duplicate titles across distinct pages`)
  const toolPaths = new Set(tools.filter(tool => tool.status === 'ready' && tool.indexable).map(tool => localizedPath(code, tool.url)))
  const descriptions = localized.filter(page => toolPaths.has(page.path)).flatMap(page => page.description.map(normalizeText))
  if (new Set(descriptions).size !== descriptions.length) failures.push(`${code}: Duplicate descriptions across distinct tools`)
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
let shareImage
try {
  const imageResponse = await fetch(new URL(shareImagePath, baseUrl), { ...requestOptions(), headers: { accept: 'image/png' } })
  assert.equal(imageResponse.status, 200, 'Sharing image is accessible without a redirect')
  const contentType = imageResponse.headers.get('content-type')
  assert.match(contentType || '', /^image\/png\b/i, 'Sharing image content type')
  const png = Buffer.from(await imageResponse.arrayBuffer())
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Sharing image PNG signature')
  assert.equal(png.toString('ascii', 12, 16), 'IHDR', 'Sharing image PNG header')
  const dimensions = [png.readUInt32BE(16), png.readUInt32BE(20)]
  assert.deepEqual(dimensions, [512, 512], 'PNG dimensions match the sharing metadata')
  shareImage = { path: shareImagePath, status: imageResponse.status, contentType, dimensions }
}
catch (error) { failures.push(`Sharing image: ${error.message}`) }

let sitemapChecked = 0
const sitemapResults = []
let robotsBody = ''
try {
  const response = await fetch(new URL('/sitemap.xml', baseUrl), { ...requestOptions(), headers: { accept: 'application/xml' } })
  assert.equal(response.status, 200, 'Sitemap HTTP status')
  assert.match(response.headers.get('content-type') || '', /application\/xml/, 'Sitemap content type')
  const entries = sitemapEntries(await response.text())
  const indexableCases = canonicalCases.filter(page => !page.robots?.includes('noindex'))
  assert.deepEqual([...entries.keys()].sort(), indexableCases.map(page => new URL(page.path, siteUrl).href).sort(), 'Sitemap covers exactly the public indexable pages')
  for (const page of indexableCases) {
    const location = new URL(page.path, siteUrl).href
    try {
      const languageLinks = entries.get(location)
      assert.deepEqual(languageLinks, [
        ...supportedLocales.map(locale => ({ rel: 'alternate', hreflang: locale.htmlLang, href: new URL(localizedPath(locale.code, page.publicPath), siteUrl).href })),
        { rel: 'alternate', hreflang: 'x-default', href: new URL(localizedPath('en', page.publicPath), siteUrl).href },
      ], 'Sitemap hreflang')
      const pageResponse = await fetch(new URL(page.path, baseUrl), requestOptions())
      assert.equal(pageResponse.status, 200, 'Sitemap URL HTTP status')
      assert.doesNotMatch(pageResponse.headers.get('x-robots-tag') || '', /\b(noindex|none)\b/i, 'Unexpected X-Robots-Tag')
      const html = await pageResponse.text()
      const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/)?.[1] || ''
      const links = tags(head, 'link')
      const meta = tags(head, 'meta')
      assert.deepEqual(links.filter(tag => tag.rel === 'canonical').map(tag => tag.href), [location], 'Self canonical')
      assert.deepEqual(links.filter(tag => tag.rel === 'alternate' && tag.hreflang), languageLinks, 'HTML hreflang matches sitemap')
      assert.deepEqual(meta.filter(tag => tag.name === 'robots').map(tag => tag.content), ['index, follow'], 'Sitemap page is indexable')
      assert.doesNotMatch(meta.filter(tag => tag.name?.toLowerCase() === 'googlebot').map(tag => tag.content).join(','), /\b(noindex|none)\b/i, 'Unexpected Googlebot noindex')
      sitemapResults.push({ location, status: pageResponse.status })
      sitemapChecked++
    }
    catch (error) { failures.push(`Sitemap URL ${location}: ${error.message}`) }
  }
}
catch (error) { failures.push(`Sitemap: ${error.message}`) }
try {
  const robots = await fetch(new URL('/robots.txt', baseUrl), { ...requestOptions(), headers: { accept: 'text/plain' } })
  assert.equal(robots.status, 200, 'robots.txt HTTP status')
  assert.match(robots.headers.get('content-type') || '', /text\/plain/, 'robots.txt content type')
  robotsBody = await robots.text()
  checkCrawlerGroups(robotsBody)
  assert.ok(robotsBody.split(/\r?\n/).includes(`Sitemap: ${new URL('/sitemap.xml', siteUrl).href}`), 'robots.txt points to the configured sitemap URL')
}
catch (error) { failures.push(`robots.txt: ${error.message}`) }
console.log(`SEO audit: ${checked}/${cases.length} page/language combinations and ${redirectsChecked}/${redirectCases.length} redirects passed.`)
console.log(`FAQ audit: ${pageResults.reduce((total, page) => total + (page.faqQuestions ?? 0), 0)} localized questions and answers checked in SSR.`)
console.log(`Sitemap audit: ${sitemapChecked} URLs checked against page canonicals, robots, and hreflang.`)
console.log(`Invalid route audit: ${notFoundChecked}/${missingPaths.length} HTTP 404 responses passed.`)
if (reportPath) {
  await writeFile(reportPath, `${JSON.stringify({
    baseUrl, siteUrl, pages: pageResults.sort((a, b) => a.path.localeCompare(b.path)), redirects: redirectResults,
    notFound: notFoundResults, sitemap: sitemapResults, sitemapChecked, robotsBody, shareImage, failures,
  }, null, 2)}\n`)
}
if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
}
