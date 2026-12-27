import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { JSDOM } from 'jsdom'
import { resolveToolStory, toolStoryBrand } from '../app/utils/tool-story.ts'
import { supportedLocales } from '../app/config/locales.ts'
import { siteConfig } from '../app/config/siteConfig.ts'
import { tools } from '../app/data/tools.ts'
import { toolCategories } from '../app/data/tool-categories.ts'
import { buildLocalePath as localizedPath } from '../app/utils/locale.ts'
import { getIndexablePublicPaths } from '../app/utils/public-paths.ts'
import { checkSiteFaq } from './lib/site-faq.mjs'
import { en } from '../app/i18n/en.ts'
import { mcpCopy, mcpPrompt } from '../app/i18n/mcp.ts'
import { listTools } from '../server/services/mcp/catalog.ts'
import { checkToolEditorial, toolFaq, visibleText } from './lib/tool-editorial.mjs'

// Read SSR HTML before any upload or interaction. Also run check:seo for Phase 2A regressions.
const [baseUrl = 'http://localhost:3001', siteUrl = 'http://localhost:3000', reportPath] = process.argv.slice(2)
const catalogs = { en }
for (const { code } of supportedLocales) {
  if (code !== 'en') catalogs[code] = (await import(`../app/i18n/${code}.ts`)).messages
}
const canonical = getIndexablePublicPaths(toolCategories, tools)
const excluded = ['/refund-policy', ...tools.filter(tool => !canonical.includes(tool.url)).map(tool => tool.url)]
const pages = [...canonical, ...excluded]
const faqIds = {
  'document-field-extractor': 'document-field-extractor-faq',
  'document-metadata-remover': 'faq',
  'markdown-to-html': 'markdown-to-html-faq',
  'local-llm-hardware-calculator': 'local-llm-hardware-calculator-faq',
  'android-tv-debloat': 'android-tv-debloat-faq',
}
function decode(value) {
  const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (_, key) => key[0] === '#'
    ? String.fromCodePoint(Number.parseInt(key.slice(key[1]?.toLowerCase() === 'x' ? 2 : 1), key[1]?.toLowerCase() === 'x' ? 16 : 10))
    : entities[key])
}
function textContent(html) { return decode(html.replace(/<!--[\s\S]*?-->|<[^>]*>/g, '')).replace(/\s+/g, ' ').trim() }
function attrs(tag) { return Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, key, value]) => [key, decode(value)])) }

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
  const document = JSDOM.fragment(html)
  const main = document.querySelector('main')
  assert.ok(main, 'SSR main landmark')
  const mainText = visibleText(main)
  const indexable = canonical.includes(path)
  assert.equal(document.querySelector('meta[name="robots"]')?.content, indexable ? 'index, follow' : 'noindex')
  if (indexable) assert.equal(document.querySelector('link[rel="canonical"]')?.getAttribute('href'), url)
  if (path === '/faq') checkSiteFaq(main, messages)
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
  let editorial
  assert.equal(apps.length, tool?.status === 'ready' ? 1 : 0, 'Only ready tools have WebApplication')
  if (apps.length) {
    const copy = messages.tools[tool.id]
    assert.equal(apps[0].name, copy.name)
    assert.equal(apps[0].description, copy.description)
    assert.equal(apps[0].url, url)
    assert.equal(apps[0].inLanguage, locale.htmlLang)
    assert.ok(mainText.includes(copy.name), 'Tool name in ordinary HTML')
    // These pages author a separate lead for the workspace. The registry description
    // still has to match WebApplication above, and the lead must appear in the body.
    const leads = {
      'video-trimmer': messages.pages.trimmer.subtitle,
      'make-picture-black-and-white': messages.tools['make-picture-black-and-white'].content.subtitle,
      'crop-image': messages.pages.crop.lead,
      'video-contact-sheet': messages.pages.contactSheet.lead,
      'video-thumbnail': messages.pages.thumbnail.lead,
    }
    const purpose = Object.hasOwn(leads, tool.id) ? leads[tool.id] : copy.description
    assert.ok(purpose && mainText.includes(purpose), 'Localized purpose in visible main content')
    const story = resolveToolStory(copy.story, messages.toolStory.defaultTitle)
    const sections = main.querySelectorAll('section.tool-story')
    assert.equal(sections.length, story ? 1 : 0, 'Only tools with a story render the section')
    if (story) {
      const section = sections[0]
      assert.equal(visibleText(section.querySelector('.tool-story-brand')), toolStoryBrand)
      assert.equal(visibleText(section.querySelector('h2')), story.title)
      assert.deepEqual([...section.querySelectorAll('p')].map(visibleText), story.paragraphs, 'Complete localized story in SSR')
      if (story.source?.attribution) {
        const credit = section.querySelector('.tool-story-credit')
        assert.ok(visibleText(credit).includes(story.source.attribution), 'Localized upstream credit in SSR')
        assert.equal(credit.querySelector('a')?.getAttribute('href'), story.source.href)
        assert.equal(visibleText(credit.querySelector('a')), story.source.label)
      }
    }
    editorial = checkToolEditorial(main, tool, messages, locale.code)
    const faq = nodes.filter(node => node['@type'] === 'FAQPage')
    const faqId = faqIds[tool.id]
    assert.equal(faq.length, faqId ? 1 : 0, 'FAQPage is only used by tools with existing FAQ markup')
    if (faqId) {
      assert.equal(faq[0]['@id'], `${url}#${faqId}`)
      assert.equal(faq[0].inLanguage, locale.htmlLang)
      const items = toolFaq(tool.id, messages, locale.code)
      assert.deepEqual(faq[0].mainEntity, items.map(({ question, answer }) => ({
        '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer },
      })), 'Schema matches the localized questions and answers rendered in main')
    }
    if (['local-llm-hardware-calculator', 'android-tv-debloat'].includes(tool.id)) {
      for (const { title, body } of Object.values(copy.content.sections)) {
        assert.ok(mainText.includes(title) && mainText.includes(body), 'Localized guide sections in HTML')
      }
    }
    if (tool.id === 'compress-image') {
      const section = main.querySelector('.compress-content')
      const { content } = copy
      assert.deepEqual([...section.querySelectorAll('h2')].map(heading => visibleText(heading)), [
        content.introTitle, content.howTitle, content.formatsTitle, content.useTitle, content.faqTitle, content.relatedTitle,
      ])
      assert.ok(visibleText(section).includes(content.useBody), 'Localized compression use cases in HTML')
    }
    if (tool.id === 'compress-image-to-target-size') {
      const section = main.querySelector('.compress-content')
      const { content } = copy
      const workspace = main.querySelector('.transform-layout')
      assert.ok(workspace.compareDocumentPosition(sections[0]) & 4, 'Workspace precedes the story')
      assert.equal(sections[0].nextElementSibling, section, 'Story directly precedes the instructions')
      assert.deepEqual([...section.querySelectorAll('h2')].map(heading => visibleText(heading)), [
        content.howTitle, content.presetsTitle, content.worksTitle, content.formatsTitle,
        content.qualityTitle, content.limitsTitle, content.faqTitle, content.relatedTitle,
      ])
    }
    if (tool.id === 'face-blur') {
      const section = main.querySelector('.face-guide')
      assert.ok(section, 'Face Blur guide and FAQ are rendered before image selection')
      const visible = visibleText(section)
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
      assert.ok(mainText.includes(messages.tools[tool.id].badge), 'UI preview is explicitly labeled')
      assert.ok(mainText.includes(messages.tools[tool.id].description), 'Actual preview capabilities are visible')
    }
    else if (tool.id === 'document-metadata-remover') {
      assert.equal(tool.indexable, false, 'Document metadata tool awaits format and browser acceptance')
      assert.match(html, /data-metadata-validation/, 'Pending acceptance notice is visible')
      assert.ok(mainText.includes(messages.pages.documentMetadata.validationPending), 'Pending acceptance notice is localized')
    }
    else assert.doesNotMatch(html, /<input[^>]*type="file"/, 'Placeholders cannot accept files')
    assert.doesNotMatch(html, /class="tool-facts"/, 'Placeholders have no active tool facts')
  }
  const webpage = nodes.filter(node => node['@type'] === 'WebPage')
  assert.equal(webpage.length, ['/about', '/mcp'].includes(path) ? 1 : 0, 'Informational page entity')
  if (webpage.length) {
    const page = messages[path.slice(1)]
    assert.equal(webpage[0].name, path === '/mcp' ? `Webify MCP ${page.title}` : page.title)
    assert.equal(webpage[0].description, page.seoDescription)
    assert.equal(webpage[0].inLanguage, locale.htmlLang)
    assert.equal(webpage[0].url, url)
  }
  if (path === '/mcp') {
    const { setup, workflow, why, tools: directory } = mcpCopy[locale.code]
    assert.deepEqual(nodes.map(node => node['@type']), ['WebPage'])
    assert.ok(!main.querySelector('input[type="file"], form'), 'Introduction only')
    assert.equal(visibleText(main.querySelector('#setup [data-mcp-prompt]')), mcpPrompt)
    const sections = [
      ['#setup', [setup.title, setup.hint, setup.copy, setup.compatibility, setup.permission]],
      ['#how-it-works', [workflow.title, ...workflow.steps.flatMap(({ role, title, body }) => [role, title, body]), workflow.note]],
      ['#why-webify', [why.title, ...why.features.flatMap(({ title, body }) => [title, body])]],
      ['#supported-tools', [directory.title, directory.subtitle]],
    ]
    for (const [selector, values] of sections) {
      const content = visibleText(main.querySelector(selector))
      for (const value of values) assert.ok(content.includes(value), `Missing MCP explanation in SSR: ${value}`)
    }
    const supported = listTools(locale.code, false).tools
    const links = [...main.querySelectorAll('#supported-tools a')]
    assert.deepEqual(links.map(anchor => anchor.dataset.mcpTool).sort(), supported.map(item => item.toolId).sort(), 'Production Discovery tools in SSR')
    for (const { toolId, name, description } of supported) {
      const anchor = links.find(item => item.dataset.mcpTool === toolId)
      const route = tools.find(item => item.id === toolId).url
      assert.equal(anchor.getAttribute('href'), localizedPath(locale.code, route), 'Ordinary localized tool link')
      assert.ok(visibleText(anchor).includes(name) && visibleText(anchor).includes(description), `Missing localized tool copy: ${toolId}`)
    }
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
  return { locale: locale.code, path: localized, indexable, schemas: nodes.map(node => node['@type']), editorial, status: 'passed' }
}
const sitemap = await fetch(new URL('/sitemap.xml', baseUrl), { redirect: 'error', signal: AbortSignal.timeout(30000) })
assert.equal(sitemap.status, 200)
const xml = new JSDOM(await sitemap.text(), { contentType: 'application/xml' })
const locations = [...xml.window.document.querySelectorAll('url > loc')].map(node => node.textContent)
xml.window.close()
const expected = supportedLocales.flatMap(({ code }) => canonical.map(path => new URL(localizedPath(code, path), siteUrl).href))
assert.deepEqual(locations.sort(), expected.sort(), 'GEO canonical inventory must equal the sitemap without duplicates')
console.log('GEO inventory', expected.length, 'canonical,', excluded.length * supportedLocales.length, 'noindex')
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
console.log(`GEO audit: ${results.length - failed.length}/${cases.length} rendered page/language cases passed; ${results.filter(result => result.editorial).length} localized tool explanations verified.`)
if (reportPath) await writeFile(reportPath, `${JSON.stringify({ baseUrl, siteUrl, canonicalCount: expected.length, noindexCount: cases.length - expected.length, results }, null, 2)}\n`)
if (failed.length) {
  console.error(failed.map(result => `${result.path}: ${result.error}`).join('\n'))
  process.exitCode = 1
}
