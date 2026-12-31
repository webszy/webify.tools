import { supportedLocales, type Locale } from '../config/locales'
import { siteConfig } from '../config/siteConfig'
import { tools } from '../data/tools'
import type { Messages } from '../i18n/en'
import { stripLocalePath } from './locale'
import { pageCanonicalUrl } from './locale-seo'

export type StructuredData = Record<string, unknown>
export interface BreadcrumbItem { name: string, path: string }

/** Use the same registry, translations, and canonical URL helper as public pages. */
export function pageStructuredData(options: {
  siteUrl: string
  path: string
  locale: Locale
  localeRoute: boolean
  messages: Messages
}): StructuredData | undefined {
  const { siteUrl, path, locale, localeRoute, messages } = options
  const publicPath = stripLocalePath(path.split(/[?#]/)[0] || '/').replace(/\/$/, '') || '/'
  const websiteId = `${new URL('/', siteUrl).href}#website`
  const url = pageCanonicalUrl(siteUrl, locale, path, localeRoute)
  const inLanguage = supportedLocales.find(item => item.code === locale)!.htmlLang
  if (publicPath === '/') {
    return {
      '@context': 'https://schema.org', '@type': 'WebSite', '@id': websiteId,
      name: siteConfig.name, url: new URL('/', siteUrl).href,
      description: messages.home.seoDescription,
      inLanguage: supportedLocales.map(item => item.htmlLang),
    }
  }
  const tool = tools.find(item => item.url === publicPath)
  if (tool?.status === 'ready') {
    const copy = messages.tools[tool.id]
    return {
      '@context': 'https://schema.org', '@type': 'WebApplication', '@id': `${url}#application`,
      name: copy.name, description: copy.description, url, inLanguage,
      applicationCategory: ['image-tools', 'video-tools', 'audio-tools'].includes(tool.category) ? 'MultimediaApplication' : 'UtilitiesApplication',
      isPartOf: { '@id': websiteId },
    }
  }
  if (publicPath === '/about' || publicPath === '/mcp') {
    const page = publicPath === '/mcp' ? messages.mcp : messages.about
    return {
      '@context': 'https://schema.org', '@type': 'WebPage', '@id': `${url}#webpage`,
      name: publicPath === '/mcp' ? `Webify MCP ${page.title}` : page.title,
      description: page.seoDescription, url, inLanguage,
      isPartOf: { '@id': websiteId },
    }
  }
}

/** Call from the visible breadcrumb component so the hierarchy cannot diverge. */
export function breadcrumbStructuredData(siteUrl: string, pageUrl: string, items: readonly BreadcrumbItem[]): StructuredData | undefined {
  if (items.length < 2) return
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', '@id': `${pageUrl}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem', position: index + 1, name: item.name,
      item: new URL(item.path, siteUrl).href,
    })),
  }
}

/** A translation containing HTML must never break out of the JSON-LD script. */
export function serializeStructuredData(data: StructuredData): string {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, character => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`)
}
