import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import MarkdownIt from 'markdown-it'
import ts from 'typescript'
import { supportedLocales, defaultLocale } from '../../app/config/locales.ts'
import { legalPolicyDate } from '../../app/config/legal.ts'
import { tools } from '../../app/data/tools.ts'
import { toolCategories } from '../../app/data/tool-categories.ts'
import { homeUpcomingTools } from '../../app/data/home-upcoming.js'
import { documentViewerCopy } from '../../app/data/document-viewer-content.ts'
import { fileTextCountCopy } from '../../app/data/file-text-count-content.ts'
import { wordCounterCopy } from '../../app/data/word-counter-content.ts'
import { en } from '../../app/i18n/en.ts'
import { codexSetup, mcpCopy, mcpEnvironments } from '../../app/i18n/mcp.ts'
import { slimdeerRepository } from '../../app/i18n/pngdeer.ts'
import { toolGuideCopy, toolGuideLabels, toolGuideLinks } from '../../app/i18n/tool-guides/index.ts'
import { absoluteLocaleUrl } from '../../app/utils/locale-seo.ts'
import { normalizePublicPath } from '../../app/utils/locale.ts'
import { parseLegalText } from '../../app/utils/legal-text.ts'
import { resolveToolStory, toolStoryBrand } from '../../app/utils/tool-story.ts'
import { getIndexablePublicPaths, isIndexablePublicPath, knownPublicPaths } from '../../app/utils/public-paths.ts'
import { getSitemapPaths, renderLocalizedSitemapXml } from '../../server/utils/sitemap.ts'

export const siteOrigin = 'https://webify.tools'
export const outputNames = ['llms.txt', 'llms-full.txt']
const markdown = new MarkdownIt({ html: false })
const root = new URL('../../', import.meta.url)

/** Reject rather than silently repair a stale, external or noncanonical URL. */
export function validateUrl(value) {
  const url = new URL(value)
  assert.equal(url.origin, siteOrigin, `Unexpected URL origin: ${value}`)
  assert.equal(url.protocol, 'https:')
  assert.ok(!url.username && !url.password && !value.includes('?') && !value.includes('#'), `Noncanonical URL: ${value}`)
  assert.equal(url.href, value, `URL must already be normalized: ${value}`)
  assert.equal(normalizePublicPath(url.pathname), url.pathname, `Noncanonical path: ${value}`)
  return value
}

function inline(value) {
  return String(value).replace(/[\\`*_[\]<>]/g, '\\$&').replace(/\n/g, ' ')
}

function link(label, url) {
  return `[${inline(label)}](${validateUrl(url)})`
}

// Keep legal links canonical and retain external policy references as text.
function prose(value, locale) {
  return String(value).split('\n').map(line => parseLegalText(line).map(segment => segment.type === 'internal'
    ? link(segment.text, absoluteLocaleUrl(siteOrigin, locale, segment.href))
    : inline(segment.text)).join('')).join('\n')
}

function requireText(value, context) {
  assert.ok(typeof value === 'string' && value.trim(), `Missing content: ${context}`)
  return value
}

export async function loadSources() {
  const catalogs = { en }
  for (const { code } of supportedLocales) {
    if (code !== 'en') catalogs[code] = (await import(`../../app/i18n/${code}.ts`)).messages
  }
  // Use the existing JSONC parser dependency, not regex, to check the committed
  // deployment origin. No .env, secrets, Nuxt server, or network is needed.
  const config = ts.parseConfigFileTextToJson('wrangler.jsonc', await readFile(new URL('wrangler.jsonc', root), 'utf8'))
  assert.ok(!config.error, 'Cannot parse wrangler.jsonc')
  assert.equal(config.config.vars.NUXT_PUBLIC_SITE_URL, siteOrigin, 'Review the documentation origin after changing the deployment domain')
  assert.equal(config.config.assets.directory, '.output/public', 'Review public asset delivery after changing the deployment directory')
  return { catalogs, locales: supportedLocales, categories: toolCategories, registeredTools: tools }
}

export function createInventory({ catalogs, locales, categories, registeredTools }) {
  assert.equal(new Set(locales.map(item => item.code)).size, locales.length, 'Duplicate locale')
  assert.equal(new Set(categories.map(item => item.slug)).size, categories.length, 'Duplicate category')
  assert.equal(new Set(registeredTools.map(item => item.id)).size, registeredTools.length, 'Duplicate tool ID')
  assert.equal(new Set(registeredTools.map(item => item.url)).size, registeredTools.length, 'Duplicate tool route')
  for (const tool of registeredTools) {
    assert.ok(['ready', 'coming'].includes(tool.status), `Unknown availability: ${tool.id}`)
    assert.ok(categories.some(category => category.slug === tool.category), `Unknown category: ${tool.id}`)
  }
  const bases = getIndexablePublicPaths(categories, registeredTools)
  const inventory = locales.flatMap(({ code }) => bases.map((path) => {
    const copy = catalogs[code]
    assert.ok(copy, `Missing locale catalog: ${code}`)
    const tool = registeredTools.find(item => item.url === path)
    const category = categories.find(item => `/${item.slug}` === path)
    let title, description, name, kind
    if (tool) {
      const localized = copy.tools[tool.id]
      assert.ok(tool.status === 'ready' && tool.indexable, `Ineligible tool: ${path}`)
      for (const field of ['input', 'output', 'how', 'limitations']) requireText(localized?.facts?.[field], `${code}/${tool.id}/facts/${field}`)
      requireText(localized?.description, `${code}/${tool.id}/description`)
      title = localized.seoTitle
      description = localized.seoDescription
      name = localized.name
      kind = 'tool'
    }
    else if (category) {
      name = copy.categories[category.slug]?.name
      title = `${requireText(name, `${code}/${path}/name`)} | Webify.tools`
      description = copy.categories[category.slug].description
      kind = 'category'
    }
    else if (path === '/') {
      title = copy.home.seoTitle
      description = copy.home.seoDescription
      name = copy.home.titleBefore + copy.home.titleAccent
      kind = 'general'
    }
    else if (['/privacy', '/terms'].includes(path)) {
      const key = path.slice(1)
      name = copy.legal[`${key}Title`]
      title = `${name} | Webify.tools`
      description = copy.legal[`${key}Description`]
      kind = 'general'
    }
    else {
      const content = copy[path.slice(1)]
      title = content?.seoTitle
      description = content?.seoDescription
      name = content?.title
      kind = 'general'
    }
    for (const [field, value] of Object.entries({ title, description, name })) requireText(value, `${code}/${path}/${field}`)
    return { locale: code, path, url: validateUrl(absoluteLocaleUrl(siteOrigin, code, path)), title, description, name, kind, tool, category }
  }))
  const urls = inventory.map(page => page.url)
  assert.equal(new Set(urls).size, urls.length, 'Duplicate canonical inventory URL')
  // Exercise the actual sitemap renderer as well as its path source. XML is
  // parsed as XML, never scraped from Vue or fetched from a running website.
  const sitemapPaths = getSitemapPaths(categories, registeredTools, locales.map(item => item.code))
  assert.deepEqual([...urls].sort(), sitemapPaths.map(path => new URL(path, siteOrigin).href).sort(), 'Inventory differs from sitemap paths')
  return inventory
}

/** Check real page files, eligibility, and the rendered sitemap without Nuxt. */
export async function validateInventory(inventory, sources) {
  const { JSDOM } = await import('jsdom')
  const xml = renderLocalizedSitemapXml(siteOrigin, getSitemapPaths(sources.categories, sources.registeredTools, sources.locales.map(item => item.code)), sources.locales)
  const dom = new JSDOM(xml, { contentType: 'application/xml' })
  try {
    const locations = [...dom.window.document.getElementsByTagName('loc')].map(node => node.textContent)
    assert.deepEqual(locations.sort(), inventory.map(page => page.url).sort(), 'Inventory differs from rendered sitemap')
  }
  finally { dom.window.close() }
  for (const path of new Set(inventory.map(page => page.path))) {
    assert.ok(isIndexablePublicPath(path), `Not publicly indexable: ${path}`)
    const relative = path === '/' ? 'index' : path.slice(1)
    const candidates = [`app/pages/${relative}.vue`, `app/pages/${relative}/index.vue`]
    const results = await Promise.allSettled(candidates.map(file => access(new URL(file, root))))
    assert.ok(results.some(result => result.status === 'fulfilled'), `No page component for ${path}`)
  }
}

function faqContent(copy, locale) {
  return Object.values(copy).filter(value => value && typeof value === 'object' && value.title).flatMap(section => [
    `###### ${inline(section.title)}`, '',
    ...Object.values(section).filter(value => value && typeof value === 'object' && value.question && value.answer)
      .flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']),
  ])
}

function longToolContent(id, locale) {
  const content = id === 'word-counter' ? wordCounterCopy(locale) : id === 'file-text-count' ? fileTextCountCopy(locale) : undefined
  if (!content) return []
  return [
    `###### ${inline(content.howToTitle)}`, '', ...content.howToSteps.map((step, index) => `${index + 1}. ${inline(step)}`), '',
    `###### ${inline(content.howItWorksTitle)}`, '', ...content.howItWorksParagraphs.flatMap(paragraph => [prose(paragraph, locale), '']),
    `###### ${inline(content.faqTitle)}`, '', ...content.faqItems.flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']),
  ]
}

function guideContent(id, locale, copy) {
  const guide = toolGuideCopy(locale, id)
  if (!guide) return []
  const lines = (guide.sections ?? []).flatMap(section => [
    `###### ${inline(section.title)}`, '',
    ...(section.body ? [prose(section.body, locale), ''] : []),
    ...(section.points?.length ? [...section.points.map(point => `- ${inline(point)}`), ''] : []),
  ])
  if (guide.faq?.length) {
    lines.push(`###### ${inline(toolGuideLabels[locale].faq)}`, '',
      ...guide.faq.flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
  }
  const related = toolGuideLinks(guide)
  assert.equal(related.length, Object.keys(guide.related ?? {}).length, `${id}: stale or ineligible related tool`)
  if (related.length) {
    lines.push(`###### ${inline(toolGuideLabels[locale].related)}`, '',
      ...related.map(item => `- ${link(copy.tools[item.id].name, absoluteLocaleUrl(siteOrigin, locale, item.url))}: ${inline(item.explanation)}`), '')
  }
  return lines
}

function pageContent(page, copy) {
  const { path, locale, tool } = page
  if (tool) {
    const facts = copy.tools[tool.id].facts
    const lines = [
      `- Status: Available`,
      `- Category: ${inline(copy.categories[tool.category].name)}`,
      `- Purpose: ${inline(copy.tools[tool.id].description)}`,
      `- ${inline(copy.toolFacts.input)}: ${inline(facts.input)}`,
      `- ${inline(copy.toolFacts.output)}: ${inline(facts.output)}`,
      `- ${inline(copy.toolFacts.how)}: ${inline(facts.how)}`,
      `- ${inline(copy.toolFacts.limitations)}: ${inline(facts.limitations)}`, '',
    ]
    if (tool.localOnly) lines.push(`**${inline(facts.privacy ? copy.nav.privacy : copy.toolFacts.privacy)}:** ${inline(facts.privacy ?? copy.toolFacts.localProcessing)}`, '')
    const story = resolveToolStory(copy.tools[tool.id].story, copy.toolStory.defaultTitle)
    if (story) {
      lines.push(`**${toolStoryBrand}**`, '', `###### ${inline(story.title)}`, '',
        ...story.paragraphs.flatMap(paragraph => [inline(paragraph), '']))
      if (story.author || story.publishedAt) lines.push([story.author, story.publishedAt].filter(Boolean).map(inline).join(' · '), '')
      if (story.source?.attribution) {
        lines.push(inline(story.source.attribution), '', `[${inline(story.source.label)}](${story.source.href})`, '')
      }
    }
    if (tool.id === 'document-viewer') {
      const content = documentViewerCopy(locale)
      lines.push(`###### ${inline(content.howToTitle)}`, '', ...content.howToSteps.map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(content.securityTitle)}`, '', ...content.securityPoints.map(point => `- ${inline(point)}`), '',
        `###### ${inline(content.howItWorksTitle)}`, '', ...content.howItWorksParagraphs.flatMap(paragraph => [prose(paragraph, locale), '']),
        `###### ${inline(content.faqTitle)}`, '', ...content.faqItems.flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'sprite-normal-map-generator') {
      const content = copy.pages.spriteNormals
      lines.push(`###### ${inline(content.aboutTitle)}`, '', prose(content.about, locale), '',
        `###### ${inline(content.howTitle)}`, '', ...content.steps.map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(content.enginesTitle)}`, '', prose(content.engines, locale), '',
        `###### ${inline(content.faqTitle)}`, '', ...content.faq.flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    const authored = copy.tools[tool.id].content
    if (tool.id === 'svg-animation-presets' && authored) {
      const optimizer = link(copy.tools['svg-optimizer'].name, absoluteLocaleUrl(siteOrigin, locale, '/image-tools/svg-optimizer'))
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `${optimizer} ${inline(authored.optimizerHelp)}`, '',
        `###### ${inline(authored.effectsTitle)}`, '',
        ...Object.values(authored.effects).map(effect => `- **${inline(effect.name)}:** ${inline(effect.use)}`), '',
        `###### ${inline(authored.formatsTitle)}`, '', prose(authored.formats, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'favicon-generator' && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        prose(authored.install, locale), '',
        `###### ${inline(authored.sizesTitle)}`, '', prose(authored.sizes, locale), '',
        `###### ${inline(authored.formatsTitle)}`, '', prose(authored.formats, locale), '',
        `###### ${inline(authored.devicesTitle)}`, '', prose(authored.devices, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (['pdf-to-image', 'image-to-pdf'].includes(tool.id) && authored) {
      lines.push(`###### ${inline(authored.faqTitle)}`, '',
        ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'face-blur' && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.methodTitle)}`, '', prose(authored.methodBody, locale), '',
        `###### ${inline(authored.stylesTitle)}`, '', prose(authored.stylesBody, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'palette-extractor' && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.formatsTitle)}`, '', prose(authored.formatsBody, locale), '',
        `###### ${inline(authored.methodTitle)}`, '', prose(authored.methodBody, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'compress-image' && authored) {
      lines.push(`###### ${inline(authored.introTitle)}`, '', prose(authored.introBody, locale), '',
        `###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.formatsTitle)}`, '',
        ...Object.entries(authored.formats).map(([format, row]) => `- **${format}:** ${inline(row.behavior)} ${inline(row.use)}`), '',
        `###### ${inline(authored.useTitle)}`, '', prose(authored.useBody, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']),
        `###### ${inline(authored.relatedTitle)}`, '',
        ...Object.entries(authored.related).map(([id, description]) => {
          const related = tools.find(item => item.id === id)
          assert.ok(related?.indexable && related.status === 'ready', `Compress Image related tool must be indexable: ${id}`)
          return `- ${link(copy.tools[id].name, absoluteLocaleUrl(siteOrigin, locale, related.url))}: ${inline(description)}`
        }), '')
    }
    if (tool.id === 'compress-image-to-target-size' && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.presetsTitle)}`, '', prose(authored.presetsBody, locale), '',
        `###### ${inline(authored.worksTitle)}`, '', prose(authored.worksBody, locale), '',
        `###### ${inline(authored.formatsTitle)}`, '',
        ...Object.entries(authored.formats).map(([format, row]) => `- **${format}:** ${inline(row.behavior)} ${inline(row.use)}`), '',
        `###### ${inline(authored.qualityTitle)}`, '', prose(authored.qualityBody, locale), '',
        `###### ${inline(authored.limitsTitle)}`, '', prose(authored.limitsBody, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']),
        `###### ${inline(authored.relatedTitle)}`, '',
        ...Object.entries(authored.related).map(([id, description]) => {
          const related = tools.find(item => item.id === id)
          assert.ok(related?.indexable && related.status === 'ready', `Target size related tool must be indexable: ${id}`)
          return `- ${link(copy.tools[id].name, absoluteLocaleUrl(siteOrigin, locale, related.url))}: ${inline(description)}`
        }), '')
    }
    if (tool.id === 'smart-print' && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.whyTitle)}`, '', ...Object.values(authored.why).map(reason => `- ${inline(reason)}`), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'make-picture-black-and-white' && authored) {
      lines.push(`###### ${inline(authored.introTitle)}`, '', prose(authored.introBody, locale), '',
        `###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'qr-generator' && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '')
      for (const key of ['inputs', 'formats']) lines.push(`###### ${inline(authored[`${key}Title`])}`, '', prose(authored[`${key}Body`], locale), '')
      lines.push(`###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'local-llm-hardware-calculator' && authored) {
      lines.push(`###### ${inline(authored.guideTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        ...Object.values(authored.sections).flatMap(section => [`###### ${inline(section.title)}`, '', prose(section.body, locale), '']),
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'android-tv-debloat' && authored) {
      lines.push(`###### ${inline(authored.guideTitle)}`, '',
        ...Object.values(authored.sections).flatMap(section => [`###### ${inline(section.title)}`, '', prose(section.body, locale), '']),
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (['document-field-extractor', 'document-metadata-remover', 'save-your-paper', 'chinese-homework-printer'].includes(tool.id) && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'markdown-to-html' && authored) {
      lines.push(`###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.syntaxTitle)}`, '', ...Object.values(authored.syntax).map(feature => `- ${inline(feature)}`), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (['sensitive-text-redactor', 'sensitive-file-redactor'].includes(tool.id) && authored) {
      lines.push(`###### ${inline(authored.aboutTitle)}`, '', prose(authored.aboutBody, locale), '',
        `###### ${inline(authored.howTitle)}`, '', ...Object.values(authored.steps).map((step, index) => `${index + 1}. ${inline(step)}`), '',
        `###### ${inline(authored.dataTitle)}`, '', prose(authored.dataBody, locale), '',
        `###### ${inline(authored.privacyTitle)}`, '', prose(authored.privacyBody, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'video-trimmer' && authored) {
      for (const key of ['intro', 'how']) lines.push(`###### ${inline(authored[`${key}Title`])}`, '', prose(authored[`${key}Body`], locale), '')
      lines.push(`###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if (tool.id === 'compress-image-with-pngdeer' && authored) {
      lines.push(prose(authored.geoDescription, locale), '',
        `###### ${inline(authored.faqTitle)}`, '', ...Object.values(authored.faq).flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']))
    }
    if ((tool.id === 'increase-video-volume' || tool.id === 'decrease-video-volume') && authored) {
      for (const key of ['intro', 'how', 'lufs', 'safety']) lines.push(`###### ${inline(authored[`${key}Title`])}`, '', prose(authored[`${key}Body`], locale), '')
      lines.push(`###### ${inline(authored.faqTitle)}`, '',
        `**${inline(authored.faqOneQuestion)}**`, '', prose(authored.faqOneAnswer, locale), '',
        `**${inline(authored.faqTwoQuestion)}**`, '', prose(authored.faqTwoAnswer, locale), '')
    }
    return [...lines, ...longToolContent(tool.id, locale), ...guideContent(tool.id, locale, copy)]
  }
  if (path === '/') return [prose(copy.home.subtitle, locale), '', prose(copy.home.privacyBody, locale), '', prose(copy.home.noAccountBody, locale), '']
  if (path === '/faq') return [prose(copy.faq.lead, locale), '', ...faqContent(copy.faq, locale)]
  if (path === '/changelog') return [prose(copy.changelog.lead, locale), '', prose(copy.changelog.releaseNote, locale), '']
  if (path === '/mcp') {
    const { interfaces, workflow, efficiency, privacy, security, example, compatibility, faqTitle, faq } = mcpCopy[locale]
    return [
      `**Webify MCP · ${inline(copy.mcp.status)}**`, '', prose(copy.mcp.lead, locale), '',
      `###### ${inline(interfaces.title)}`, '',
      `- ${inline(interfaces.human)}: ${inline(interfaces.humanBody)}`,
      `- ${inline(interfaces.agent)}: ${inline(interfaces.agentBody)}`, '',
      `###### ${inline(workflow.title)}`, '', prose(workflow.plan, locale), '',
      'Streamable HTTP', '', '```sh', ...codexSetup, '```', '', prose(workflow.setup, locale), '',
      ...workflow.steps.map((step, index) => `${index + 1}. **${inline(step.title)}** — ${inline(step.body)}`), '',
      `###### ${inline(efficiency.title)}`, '', prose(efficiency.body, locale), '',
      `###### ${inline(privacy.title)}`, '', prose(privacy.body, locale), '',
      ...privacy.principles.map(item => `- ${inline(item)}`), '',
      `###### ${inline(security.title)}`, '', ...security.boundaries.map(item => `- ${inline(item)}`), '',
      link(copy.nav.privacyPolicy, absoluteLocaleUrl(siteOrigin, locale, '/privacy')), '',
      `###### ${inline(example.title)}`, '', inline(example.prompt), '', prose(example.note, locale), '',
      ...example.steps.map((step, index) => `${index + 1}. ${inline(step)}`), '',
      `###### ${inline(compatibility.title)}`, '', prose(compatibility.body, locale), '',
      ...mcpEnvironments.map(project => `- ${inline(project.name)} — ${inline(project.testedWithHost ? compatibility.tested : compatibility.pending)}`), '',
      `###### ${inline(faqTitle)}`, '', ...faq.flatMap(item => [`**${inline(item.question)}**`, '', prose(item.answer, locale), '']),
    ]
  }
  if (path === '/about') return ['lead', 'intro', 'idea', 'local', 'whyBody', 'independentGoal'].flatMap(key => [prose(copy.about[key], locale), ''])
  if (['/privacy', '/terms'].includes(path)) {
    const kind = path.slice(1)
    const sections = copy.legal[kind]
    return [`Policy date: ${legalPolicyDate}`, '', prose(copy.legal.languageNotice, locale), '',
      ...Object.entries(sections).filter(([key]) => key.endsWith('Body')).flatMap(([key, body]) => [
        `###### ${inline(sections[key.replace(/Body$/, 'Title')])}`, '', prose(body, locale), '',
      ])]
  }
  return []
}

export function renderDocuments(sources, inventory = createInventory(sources)) {
  const { catalogs, locales, categories, registeredTools } = sources
  const english = catalogs[defaultLocale]
  const available = registeredTools.filter(tool => tool.status === 'ready' && tool.indexable)
  const canonical = path => absoluteLocaleUrl(siteOrigin, defaultLocale, path)
  const generated = '> Generated locally with `pnpm generate:llms`. Do not edit this file by hand.'
  const index = [
    '# Webify.tools', '', generated, '', english.about.intro, '',
    english.home.privacyBody, '', english.home.localProcessingBody, '', english.home.noAccountBody, '',
  ]
  for (const { slug } of categories.filter(category => category.slug !== 'popular-tools')) {
    index.push(`## ${inline(english.categories[slug].name)}`, '',
      `- ${link(english.categories[slug].name, canonical(`/${slug}`))}: ${inline(english.categories[slug].description)}`,
      ...available.filter(tool => tool.category === slug).map(tool => `- ${link(english.tools[tool.id].name, canonical(tool.url))}: ${inline(english.tools[tool.id].description)}`), '')
  }
  index.push('## General Information', '',
    ...['/popular-tools', '/about', '/faq', '/changelog', '/privacy', '/terms'].map(path => {
      const page = inventory.find(item => item.locale === defaultLocale && item.path === path)
      return `- ${link(page.name, page.url)}`
    }),
    `- ${link('Webify MCP', canonical('/mcp'))} — ${inline(english.mcp.status)}. ${inline(english.mcp.seoDescription)}`,
    `- ${link('Comprehensive documentation', `${siteOrigin}/llms-full.txt`)}`,
    `- ${link('Complete URL inventory (sitemap)', `${siteOrigin}/sitemap.xml`)}`, '', '## Languages', '',
    ...locales.map(locale => `- ${link(locale.name, absoluteLocaleUrl(siteOrigin, locale.code, '/'))}`), '')

  const full = [
    '# Webify.tools — Full Documentation', '', generated, '',
    '## Site overview', '', english.about.intro, '', english.home.noAccountBody, '',
    ...['uploads', 'storage', 'metadata'].flatMap(key => [english.faq.filesPrivacy[key].answer, '']),
    ...['browsers', 'largeFiles', 'mobile', 'offline'].flatMap(key => [english.faq.compatibility[key].answer, '']),
    'Technical behavior is shared across locales. Each inventory entry below uses the page’s authored title, SEO description, formats, usage and limitations. Navigation, footer and transient interface labels are omitted.', '',
    '## Available tools', '',
    ...categories.filter(category => category.slug !== 'popular-tools').flatMap(({ slug }) => [
      `### ${inline(english.categories[slug].name)}`, '',
      ...available.filter(tool => tool.category === slug).map(tool => `- ${link(english.tools[tool.id].name, canonical(tool.url))}: ${inline(english.tools[tool.id].description)}`), '',
    ]),
    '## Coming Soon', '',
    'These tools are awaiting release. No operational URLs are published here.', '',
    ...registeredTools.filter(tool => tool.status === 'coming').map(tool => `- **${inline(english.tools[tool.id].name)}** — Coming Soon. ${inline(english.tools[tool.id].description)}`), '',
    '### Other homepage ideas', '',
    'The homepage also lists these ideas without an available tool registration or working URL:', '',
    ...homeUpcomingTools.map(item => `- ${inline(requireText(english.home.upcoming[item.id], `home.upcoming.${item.id}`))}`), '',
    '## Public page inventory', '',
    `${inventory.length} unique canonical public URLs. Coverage exactly matches the local sitemap source; no sitemap entries are excluded.`, '',
  ]
  for (const locale of locales) {
    const pages = inventory.filter(page => page.locale === locale.code)
    full.push(`### ${inline(locale.name)} (${locale.code}) — ${pages.length} pages`, '')
    for (const group of ['general', 'category', ...categories.map(category => category.slug)]) {
      const entries = pages.filter(page => group === 'general' || group === 'category' ? page.kind === group : page.tool?.category === group)
      if (!entries.length) continue
      full.push(`#### ${group === 'general' ? 'General Information' : group === 'category' ? 'Category Pages' : inline(catalogs[locale.code].categories[group].name)}`, '')
      for (const page of entries) {
        full.push(`##### ${inline(page.name)}`, '',
          `- Canonical URL: ${link(page.url, page.url)}`,
          `- Title: ${inline(page.title)}`,
          `- Description: ${inline(page.description)}`, '', ...pageContent(page, catalogs[locale.code]))
      }
    }
  }
  full.push('## Inventory exclusions', '',
    'No eligible sitemap pages are omitted. The following known paths are outside the sitemap and are not canonical inventory entries:', '',
    ...knownPublicPaths.filter(path => !isIndexablePublicPath(path)).map(path => `- \`${path}\`: ${registeredTools.some(tool => tool.url === path && tool.status === 'coming') ? 'Coming Soon; noindex.' : path === '/refund-policy' ? 'Unpublished policy; noindex.' : 'Legacy redirect to its registered canonical tool.'}`), '',
    'The short URLs `/save-your-paper`, `/chinese-homework-printer` and `/mcp` serve their English pages directly. Their canonical URLs use `/en/`. Legacy /pdf-tools routes redirect to Document Tools, and the old /en/ homepage redirects to /. APIs, assets, account/billing endpoints, invalid locales and unknown paths are not public indexable pages.', '',
    `- ${link('Sitemap', `${siteOrigin}/sitemap.xml`)}`,
    `- ${link('Concise index', `${siteOrigin}/llms.txt`)}`, '')
  return { 'llms.txt': index.join('\n'), 'llms-full.txt': full.join('\n') }
}

export function validateDocuments(documents, inventory) {
  const eligibleUrls = new Set(inventory.map(page => page.url))
  const assetUrls = new Set(outputNames.map(name => `${siteOrigin}/${name}`).concat(`${siteOrigin}/sitemap.xml`))
  for (const name of outputNames) {
    const source = documents[name]
    const upstreamSources = name === 'llms-full.txt' ? [slimdeerRepository] : []
    assert.ok(source.startsWith('# Webify.tools') && source.endsWith('\n'), `${name}: missing Markdown heading or final newline`)
    assert.equal(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(source)), source, `${name}: invalid UTF-8`)
    assert.ok(![...source].some(character => character.charCodeAt(0) < 32 && character !== '\n' && character !== '\t'), `${name}: control character`)
    const placeholder = source.match(/\uFFFD|\b(?:TODO|TBD|PLACEHOLDER|undefined)\b|lorem ipsum|\{(?:name|count|date|page|total)\}/)
    assert.ok(!placeholder, `${name}: unresolved content: ${placeholder?.[0]}`)
    for (const [url] of source.matchAll(/\b[a-z][a-z\d+.-]*:\/\/[^\s<>"()]+/gi)) {
      if (!upstreamSources.includes(url)) validateUrl(url)
    }
    const tokens = markdown.parse(source, {})
    const links = []
    const visit = (items) => {
      for (const token of items) {
        if (token.type === 'link_open') links.push(token.attrGet('href'))
        assert.notEqual(token.type, 'image', `${name}: unexpected image resource`)
        if (token.children) visit(token.children)
      }
    }
    visit(tokens)
    assert.ok(links.length, `${name}: no Markdown links`)
    for (const href of links) {
      if (upstreamSources.includes(href)) continue
      validateUrl(href)
      assert.ok(eligibleUrls.has(href) || assetUrls.has(href), `${name}: nonpublic or stale link: ${href}`)
    }
  }
  const records = [...documents['llms-full.txt'].matchAll(/^- Canonical URL: \[([^\]]+)\]\(([^)]+)\)$/gm)]
  assert.ok(records.every(([, label, target]) => label === target), 'Mismatched inventory URL label')
  assert.deepEqual(records.map(([, , target]) => target).sort(), [...eligibleUrls].sort(), 'Rendered inventory must contain every URL exactly once')
}
