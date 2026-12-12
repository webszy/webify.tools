import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toolCategories } from '../../app/data/tool-categories.ts'
import { tools } from '../../app/data/tools.ts'
import { supportedLocales } from '../../app/config/locales.ts'
import { localeAlternates, pageCanonicalUrl } from '../../app/utils/locale-seo.ts'
import { stripLocalePath } from '../../app/utils/locale.ts'
import { isIndexablePublicPath } from '../../app/utils/public-paths.ts'
import { getSitemapPaths, renderLocalizedSitemapXml, renderSitemapXml } from './sitemap.ts'

test('sitemap includes categories and only completed tool pages', () => {
  const paths = getSitemapPaths(
    [{ slug: 'image-tools' }, { slug: 'popular-tools' }],
    [
      { url: '/image-tools/compress-image', status: 'ready' },
      { url: '/image-tools/resize-image', status: 'ready', indexable: true },
      { url: '/image-tools/private-preview', status: 'ready', indexable: false },
      { url: '/image-tools/resize-image', status: 'ready', indexable: true },
      { url: '/document-tools/planned-preview', status: 'coming', indexable: true },
    ],
    ['en'],
  )

  assert.deepEqual(paths, ['/', '/en/privacy', '/en/terms', '/en/about', '/en/faq', '/en/changelog', '/en/mcp', '/en/image-tools', '/en/popular-tools', '/en/image-tools/resize-image'])
})

test('page language alternates and sitemap use the same indexability eligibility', () => {
  const paths = getSitemapPaths(toolCategories, tools, supportedLocales.map(locale => locale.code))
  for (const { code } of supportedLocales) {
    for (const path of paths.filter(path => path.startsWith(`/${code}/`))) {
      assert.equal(isIndexablePublicPath(`${path}?utm_source=test#section`), true, path)
    }
    for (const tool of tools) {
      const path = `/${code}${tool.url}`
      assert.equal(isIndexablePublicPath(path), paths.includes(path), path)
      assert.equal(isIndexablePublicPath(`${path}/`), paths.includes(path), path)
    }
    for (const path of ['/refund-policy', '/pdf-tools', '/video-tools/extract-video-frames', '/metadata-tools/remove-metadata', '/not-a-page']) {
      assert.equal(isIndexablePublicPath(`/${code}${path}`), false, path)
    }
  }
})

test('sitemap lists Document Tools and does not keep PDF Tools as canonical', () => {
  const locales = ['en', 'zh-cn', 'zh-tw', 'ja', 'es'] as const
  const paths = getSitemapPaths(toolCategories, tools, locales)
  for (const locale of locales) {
    for (const path of [
      locale === 'en' ? '/' : `/${locale}/`,
      `/${locale}/document-tools`,
      `/${locale}/document-tools/merge-pdf`,
      `/${locale}/document-tools/split-pdf`,
      `/${locale}/document-tools/markdown-to-html`,
      `/${locale}/document-tools/document-field-extractor`,
      `/${locale}/document-tools/pdf-to-image`,
      `/${locale}/document-tools/image-to-pdf`,
      `/${locale}/print-multiple-images-on-one-page`,
      `/${locale}/save-your-paper`,
      `/${locale}/chinese-homework-printer`,
      `/${locale}/image-tools/compress-image`,
    ]) {
      assert.ok(paths.includes(path), path)
    }
    assert.equal(paths.includes(`/${locale}/image-tools/resize-image`), true)
    assert.equal(paths.includes(`/${locale}/document-tools/document-viewer`), true)
  }
  assert.equal(paths.includes('/'), true)
  assert.equal(paths.includes('/en/'), false)
  assert.equal(paths.includes('/document-tools'), false)
  assert.equal(paths.some(path => path.includes('pdf-tools')), false)
  const slugs = toolCategories.map(category => category.slug)
  assert.equal(slugs.includes('document-tools'), true)
  assert.equal((slugs as string[]).includes('pdf-tools'), false)
  assert.deepEqual(
    tools.filter(tool => tool.category === 'document-tools').map(tool => tool.id),
    ['smart-print', 'save-your-paper', 'chinese-homework-printer', 'merge-pdf', 'split-pdf', 'pdf-to-image', 'image-to-pdf', 'document-viewer', 'markdown-to-html', 'document-field-extractor'],
  )
})

test('sitemap covers all live public pages in every language and excludes noindex pages and redirects', () => {
  const paths = getSitemapPaths(toolCategories, tools, supportedLocales.map(locale => locale.code))
  const publicTools = tools.filter(tool => tool.status === 'ready' && tool.indexable)
  assert.equal(paths.length, (7 + toolCategories.length + publicTools.length) * supportedLocales.length)
  assert.ok(!paths.includes('/mcp'))
  assert.equal(new Set(paths).size, paths.length)
  for (const { code } of supportedLocales) {
    assert.equal(paths.includes(`/${code}/pricing`), false)
    assert.equal(paths.includes(`/${code}/text-tools`), true, `${code} /text-tools`)
    assert.equal(paths.includes(`/${code}/text-tools/word-counter`), true, `${code} /text-tools/word-counter`)
    assert.equal(paths.includes(`/${code}/text-tools/file-text-count`), true, `${code} /text-tools/file-text-count`)
    assert.equal(paths.includes(`/${code}/image-tools/svg-optimizer`), true, `${code} /image-tools/svg-optimizer`)
    for (const tool of tools) {
      assert.equal(paths.includes(`/${code}${tool.url}`), tool.status === 'ready', `${code} ${tool.url}`)
    }
    for (const path of ['/privacy', '/terms', '/about', '/faq', '/changelog', '/mcp']) {
      assert.equal(paths.includes(`/${code}${path}`), true, `${code} ${path}`)
    }
    for (const path of ['/refund-policy', '/video-tools/extract-video-frames', '/metadata-tools/remove-metadata']) {
      assert.equal(paths.includes(`/${code}${path}`), false, `${code} ${path}`)
    }
  }
  assert.equal(paths.some(path => /\/(login|dashboard)(\/|$)/.test(path)), false)
})

test('localized sitemap agrees with self canonicals and hreflang', () => {
  const paths = getSitemapPaths(toolCategories, tools, supportedLocales.map(locale => locale.code))
  const xml = renderLocalizedSitemapXml('https://webify.tools', paths, supportedLocales)
  assert.match(xml, /<loc>https:\/\/webify\.tools\/en\/privacy<\/loc>/)
  assert.match(xml, /hreflang="x-default" href="https:\/\/webify\.tools\/en\/privacy"/)
  assert.match(xml, /hreflang="zh-TW" href="https:\/\/webify\.tools\/zh-tw\/terms"/)
  assert.match(xml, /<loc>https:\/\/webify\.tools\/ja\/document-tools\/merge-pdf<\/loc>/)
  assert.match(xml, /hreflang="ja" href="https:\/\/webify\.tools\/ja\/document-tools\/merge-pdf"/)
  assert.match(xml, /hreflang="zh-CN" href="https:\/\/webify\.tools\/zh-cn\/document-tools\/merge-pdf"/)
  assert.match(xml, /hreflang="x-default" href="https:\/\/webify\.tools\/en\/document-tools\/merge-pdf"/)
  assert.equal(xml.includes('/pdf-tools'), false)
  assert.equal(xml.includes('https://webify.tools/document-tools<'), false)
  assert.equal((xml.match(/<loc>https:\/\/webify\.tools\/<\/loc>/g) ?? []).length, 1)
  assert.equal(xml.includes('https://webify.tools/en/"'), false)
  assert.equal(xml.includes('https://webify.tools/en/<'), false)

  const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(match => match[1]!)
  assert.equal(entries.length, paths.length)
  const locations = entries.map(entry => entry.match(/<loc>([^<]+)<\/loc>/)![1]!)
  assert.deepEqual(new Set(locations), new Set(paths.map(path => new URL(path, 'https://webify.tools').href)))
  for (const entry of entries) {
    const location = entry.match(/<loc>([^<]+)<\/loc>/)![1]!
    const pathname = new URL(location).pathname
    const locale = supportedLocales.find(item => pathname === '/' ? item.code === 'en' : pathname.startsWith(`/${item.code}/`))!
    assert.equal(location, pageCanonicalUrl('https://webify.tools', locale.code, pathname, true))
    const links = [...entry.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/g)]
      .map(([, hreflang, href]) => ({ hreflang, href }))
    assert.deepEqual(links, localeAlternates('https://webify.tools', stripLocalePath(pathname)))
    assert.ok(links.some(link => link.hreflang === locale.htmlLang && link.href === location))
  }
})

test('sitemap emits absolute escaped URLs using the configured origin', () => {
  const xml = renderSitemapXml('https://webify.tools', ['/', '/image-tools', '/search?a=1&b=2'])

  assert.match(xml, /<loc>https:\/\/webify\.tools\/image-tools<\/loc>/)
  assert.match(xml, /<loc>https:\/\/webify\.tools\/search\?a=1&amp;b=2<\/loc>/)
  assert.equal((xml.match(/<url>/g) ?? []).length, 3)
  assert.throws(() => renderSitemapXml('https://webify.tools', ['//other.example/path']))
})
