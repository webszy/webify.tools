import assert from 'node:assert/strict'
import test from 'node:test'
import { supportedLocales } from '../config/locales'
import { siteConfig } from '../config/siteConfig'
import { tools } from '../data/tools'
import { en, type Messages } from '../i18n/en'
import { breadcrumbStructuredData, pageStructuredData, serializeStructuredData } from './structured-data'

const siteUrl = 'https://webify.tools'

test('one website entity uses the public identity without inventing a search action', () => {
  const website = pageStructuredData({ siteUrl, path: '/en/', locale: 'en', localeRoute: true, messages: en })!
  assert.equal(website['@type'], 'WebSite')
  assert.equal(website.name, siteConfig.name)
  assert.equal(website['@id'], `${siteUrl}/#website`)
  assert.equal(website.description, en.home.seoDescription)
  assert.deepEqual(website.inLanguage, supportedLocales.map(locale => locale.htmlLang))
  assert.equal(website.potentialAction, undefined)
})

test('every ready tool has localized facts and truthful software data; placeholders have none', async () => {
  for (const locale of supportedLocales) {
    const messages: Messages = locale.code === 'en' ? en : (await import(`../i18n/${locale.code}`)).messages
    for (const tool of tools) {
      const path = `/${locale.code}${tool.url}`
      const schema = pageStructuredData({ siteUrl, path: `${path}/?utm_source=audit#test`, locale: locale.code, localeRoute: true, messages })
      if (tool.status === 'coming') {
        assert.equal(schema, undefined, `${locale.code} ${tool.id}`)
        if (tool.uiPreview) assert.equal(tool.indexable, false, 'UI previews must not be indexed or advertised as applications')
        else if (tool.id === 'document-metadata-remover') {
          assert.equal(tool.indexable, false, 'Pending document metadata acceptance stays outside the index')
          assert.ok(messages.pages.documentMetadata.validationPending.trim(), 'Pending acceptance is labeled')
          for (const fact of Object.values(messages.tools[tool.id].facts)) assert.ok(fact.trim(), 'Implementation facts are prepared for acceptance')
        }
        else assert.equal('facts' in messages.tools[tool.id], false)
        continue
      }
      assert.equal(schema?.['@type'], 'WebApplication')
      assert.equal(schema.url, `${siteUrl}${path}`)
      assert.equal(schema.name, messages.tools[tool.id].name)
      assert.equal(schema.description, messages.tools[tool.id].description)
      assert.equal(schema.inLanguage, locale.htmlLang)
      assert.deepEqual(schema.isPartOf, { '@id': `${siteUrl}/#website` })
      for (const key of ['offers', 'aggregateRating', 'review', 'downloadUrl', 'datePublished', 'dateModified', 'operatingSystem']) {
        assert.equal(schema[key], undefined, `${tool.id} must not invent ${key}`)
      }
      assert.equal(tool.localOnly, true, tool.id)
      const copy = messages.tools[tool.id]
      assert.ok('facts' in copy, `${locale.code} ${tool.id} facts`)
      for (const key of ['input', 'output', 'how', 'limitations'] as const) {
        assert.ok(copy.facts[key].trim(), `${locale.code} ${tool.id} ${key}`)
        if (locale.code !== 'en') {
          assert.notEqual(copy.facts[key], (en.tools[tool.id] as typeof copy).facts[key], `${locale.code} ${tool.id} ${key} must be translated`)
        }
      }
    }
  }
})

test('breadcrumb data preserves the supplied visible hierarchy and localized paths', () => {
  const schema = breadcrumbStructuredData(siteUrl, `${siteUrl}/ja/image-tools/resize-image`, [
    { name: '画像ツール', path: '/ja/image-tools' },
    { name: '画像リサイズ', path: '/ja/image-tools/resize-image' },
  ])!
  assert.deepEqual(schema.itemListElement, [
    { '@type': 'ListItem', position: 1, name: '画像ツール', item: `${siteUrl}/ja/image-tools` },
    { '@type': 'ListItem', position: 2, name: '画像リサイズ', item: `${siteUrl}/ja/image-tools/resize-image` },
  ])
  assert.equal(breadcrumbStructuredData(siteUrl, siteUrl, []), undefined)
})

test('JSON-LD translations cannot escape their script element', () => {
  const input = { description: '</script><img src=x onerror=alert(1)> & \u2028\u2029' }
  const serialized = serializeStructuredData(input)
  assert.doesNotMatch(serialized, /[<>&\u2028\u2029]/)
  assert.deepEqual(JSON.parse(serialized), input)
})
