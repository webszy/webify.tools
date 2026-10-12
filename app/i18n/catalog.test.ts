import assert from 'node:assert/strict'
import test from 'node:test'
import { tools } from '../data/tools'
import { toolCategories } from '../data/tool-categories'
import { supportedLocales } from '../config/locales'
import { en } from './en'
import { lookup, messageKeys } from './translate'

const catalogs = {
  'zh-cn': () => import('./zh-cn'),
  'zh-tw': () => import('./zh-tw'),
  ja: () => import('./ja'),
  es: () => import('./es'),
} as const

const englishKeys = messageKeys(en).sort()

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

test('category and tool ids resolve in every catalog', async () => {
  for (const load of Object.values(catalogs)) {
    const { messages } = await load()
    for (const category of toolCategories) {
      assert.equal(typeof messages.categories[category.slug].name, 'string')
      assert.equal(messages.categories[category.slug].name.includes('Webify'), false)
    }
    for (const tool of tools) {
      assert.equal(typeof messages.tools[tool.id].name, 'string')
      assert.match(messages.tools[tool.id].seoTitle, /\| Webify\.tools$/)
    }
  }
  assert.equal(en.categories['document-tools'].name, 'Document Tools')
})

test('every language has nonempty SEO copy for home, categories, tools, legal and account pages', async () => {
  const seoKeys = [
    'home.seoTitle', 'home.seoDescription',
    'nav.signIn', 'auth.loginDescription', 'auth.dashboard', 'auth.dashboardDescription',
    'billing.pricingTitle', 'billing.pricingDescription', 'billing.billingTitle', 'billing.billingDescription',
    'billing.paymentStatus', 'billing.paymentDescription', 'billing.checkoutCanceled', 'billing.checkoutDescription',
    'legal.privacyTitle', 'legal.privacyDescription', 'legal.termsTitle', 'legal.termsDescription',
    'legal.refundTitle', 'legal.refundDescription',
    ...toolCategories.flatMap(({ slug }) => [`categories.${slug}.name`, `categories.${slug}.description`]),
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
