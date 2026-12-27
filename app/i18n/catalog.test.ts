import assert from 'node:assert/strict'
import test from 'node:test'
import { tools } from '../data/tools'
import { toolCategories } from '../data/tool-categories'
import { homeCategories } from '../data/home-categories'
import { supportedLocales } from '../config/locales'
import { en } from './en'
import { mcpCopy, mcpGuideCopy, mcpPrompt } from './mcp'
import { lookup, messageKeys } from './translate'
import { toolGuideCopy, toolGuideLinks } from './tool-guides'
import { resolveToolStory } from '../utils/tool-story'

const catalogs = {
  'zh-cn': () => import('./zh-cn'),
  'zh-tw': () => import('./zh-tw'),
  ja: () => import('./ja'),
  es: () => import('./es'),
} as const

const englishKeys = messageKeys(en).sort()

test('stories require a paragraph and use only supplied, valid credits', () => {
  assert.equal(resolveToolStory(undefined, 'Default'), undefined)
  assert.equal(resolveToolStory({ title: 'Title', paragraphs: ['  ', ''], author: 'Editor' }, 'Default'), undefined)
  assert.deepEqual(resolveToolStory({ title: ' ', paragraphs: [' One ', '', 'Two'], publishedAt: '2026-02-30' }, 'Default'), {
    title: 'Default', paragraphs: ['One', 'Two'], author: undefined, publishedAt: undefined, source: undefined,
  })
  assert.deepEqual(resolveToolStory({ title: 'Custom', paragraphs: ['Body'], author: 'Editor', publishedAt: '2026-02-28' }, 'Default'), {
    title: 'Custom', paragraphs: ['Body'], author: 'Editor', publishedAt: '2026-02-28', source: undefined,
  })
  const source = { href: 'https://example.com/story', label: 'Original story' }
  const resolveSource = (href: string, label: string) => resolveToolStory({ paragraphs: ['Body'], source: { href, label } }, 'Default')?.source
  assert.deepEqual(resolveSource(source.href, source.label), source)
  assert.equal(resolveSource('javascript:void(0)', source.label), undefined)
  assert.equal(resolveSource('https://', source.label), undefined)
  assert.equal(resolveSource(source.href, ' '), undefined)
})

function placeholders(value: string) {
  return [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
}

test('locale catalogs match the english key set and placeholders', async () => {
  for (const [code, load] of Object.entries(catalogs)) {
    const { messages } = await load()
    const keys = messageKeys(messages).sort()
    assert.deepEqual(keys, englishKeys, code)
    for (const key of englishKeys) {
      const english = key.split('.').reduce<unknown>((current, part) => (current as Record<string, unknown>)[part], en)
      const translated = key.split('.').reduce<unknown>((current, part) => (current as Record<string, unknown>)[part], messages)
      if (typeof english === 'string' && typeof translated === 'string') {
        assert.deepEqual(placeholders(translated), placeholders(english), `${code} ${key}`)
      }
    }
  }
})

test('MCP uses one English connection prompt across localized setup, workflow and tool sections', async () => {
  assert.equal(mcpPrompt, 'Connect to Webify MCP at https://webify.tools/api/mcp and use its execution recipes to run tools locally in my browser.')
  for (const { code } of supportedLocales) {
    const copy = mcpCopy[code]
    const messages = code === 'en' ? en : (await catalogs[code]()).messages
    assert.equal(copy.workflow.steps.length, 3)
    assert.equal(copy.workflow.steps[1]?.role, 'Webify MCP')
    assert.equal(copy.why.features.length, 4)
    assert.equal(new Set([copy.setup.copy, copy.setup.copied, copy.setup.failed]).size, 3)
    for (const [localized, english] of [[messages.mcp, en.mcp], [copy, mcpCopy.en], [mcpGuideCopy[code], mcpGuideCopy.en]]) {
      const keys = messageKeys(english).sort()
      assert.deepEqual(messageKeys(localized).sort(), keys, code)
      for (const key of keys) {
        const value = lookup(localized, key)
        const original = lookup(english, key)
        assert.ok(typeof value === 'string' && value.trim(), `${code} mcp.${key}`)
        assert.deepEqual(placeholders(value), placeholders(String(original)))
        if (code !== 'en' && key !== 'workflow.steps.1.role') assert.notEqual(value, original, `${code} mcp.${key}`)
      }
    }
  }
})

test('category and tool ids resolve in every catalog', async () => {
  for (const load of Object.values(catalogs)) {
    const { messages } = await load()
    for (const category of toolCategories) {
      assert.equal(typeof messages.categories[category.slug].name, 'string')
      assert.equal(messages.categories[category.slug].name.includes('Webify'), false)
    }
    for (const tool of tools) {
      assert.equal(typeof messages.tools[tool.id].name, 'string')
      assert.match(messages.tools[tool.id].seoTitle, /\| Webify$/)
    }
  }
  assert.equal(en.categories['document-tools'].name, 'Document Tools')
})

test('tool guidance and next steps are localized and refer to public tools', () => {
  for (const { id } of tools) {
    const english = toolGuideCopy('en', id)
    for (const { code } of supportedLocales) {
      const guide = toolGuideCopy(code, id)
      assert.equal(Boolean(guide), Boolean(english), `${code}/${id} guide coverage`)
      if (!english || !guide) continue
      const keys = messageKeys(english).sort()
      assert.ok(keys.length > 0, `${id} has useful guidance`)
      assert.deepEqual(messageKeys(guide).sort(), keys, `${code}/${id} guide keys`)
      for (const key of keys) {
        const value = lookup(guide, key)
        assert.ok(typeof value === 'string' && value.trim(), `${code}/${id}/${key}`)
        assert.deepEqual(placeholders(value), placeholders(String(lookup(english, key))), `${code}/${id}/${key} placeholders`)
        if (code !== 'en') assert.notEqual(value, lookup(english, key), `${code}/${id}/${key} needs a translation`)
      }
      const related = toolGuideLinks(guide)
      assert.equal(related.length, Object.keys(guide.related ?? {}).length, `${code}/${id} has a stale recommendation`)
      assert.ok(related.every(tool => tool.id !== id), `${id} links to itself`)
    }
  }
})

test('every tool declares a homepage category that exists in every catalog', async () => {
  const ids = homeCategories.map(category => category.id)
  for (const tool of tools) {
    assert.ok(ids.includes(tool.homeCategory), `${tool.id} has an unknown homeCategory: ${tool.homeCategory}`)
  }
  // `all` is an aggregate filter, never a stored tool property.
  assert.equal(ids.some(id => (id as string) === 'all'), false)
  assert.deepEqual(Object.keys(en.homeCategories).sort(), [...ids].sort())
  for (const [code, load] of Object.entries(catalogs)) {
    const { messages } = await load()
    assert.deepEqual(Object.keys(messages.homeCategories).sort(), [...ids].sort(), code)
    for (const id of ids) {
      assert.equal(typeof messages.homeCategories[id].short, 'string', `${code} homeCategories.${id}.short`)
      assert.equal(typeof messages.homeCategories[id].hint, 'string', `${code} homeCategories.${id}.hint`)
    }
  }
})

test('every language has nonempty SEO copy for home, categories, tools and legal pages', async () => {
  const seoKeys = [
    'home.seoTitle', 'home.seoDescription',
    'legal.privacyTitle', 'legal.privacyDescription', 'legal.termsTitle', 'legal.termsDescription',
    'about.seoTitle', 'about.seoDescription',
    'faq.seoTitle', 'faq.seoDescription',
    'changelog.seoTitle', 'changelog.seoDescription',
    'mcp.seoTitle', 'mcp.seoDescription',
    'legal.refundTitle', 'legal.refundDescription',
    ...toolCategories.flatMap(({ slug }) => [`categories.${slug}.name`, `categories.${slug}.description`]),
    ...homeCategories.flatMap(({ id }) => [`homeCategories.${id}.name`, `homeCategories.${id}.description`]),
    ...tools.flatMap(({ id }) => [`tools.${id}.seoTitle`, `tools.${id}.seoDescription`]),
  ]
  for (const { code } of supportedLocales) {
    const messages = code === 'en' ? en : (await catalogs[code]()).messages
    for (const key of seoKeys) {
      const value = lookup(messages, key)
      assert.equal(typeof value, 'string', `${code} ${key}`)
      assert.ok(typeof value === 'string' && value.trim().length > 0, `${code} ${key} is empty`)
      assert.doesNotMatch(String(value), /\{\w+\}/, `${code} ${key} has an unresolved placeholder`)
      if (code !== 'en' && /description$/i.test(key)) {
        assert.notEqual(value, lookup(en, key), `${code} ${key} must be translated`)
      }
    }
  }
})
