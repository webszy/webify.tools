import { stripLocalePath } from '../../app/utils/locale'

export function getSitemapPaths(
  categories: readonly { slug: string }[],
  tools: readonly { url: string, status: 'ready' | 'coming', indexable?: boolean }[],
  locales: readonly string[],
): string[] {
  const bases = [...new Set([
    '/',
    '/privacy',
    '/terms',
    '/about',
    ...categories.map(category => `/${category.slug}`),
    ...tools.filter(tool => tool.status === 'ready' && tool.indexable).map(tool => tool.url),
  ])]
  return locales.flatMap(locale => bases.map(path => path === '/' ? `/${locale}/` : `/${locale}${path}`))
}

export function renderLocalizedSitemapXml(
  siteUrl: string,
  paths: readonly string[],
  locales: readonly { code: string, htmlLang: string }[],
): string {
  const origin = new URL('/', siteUrl)
  if (!['http:', 'https:'].includes(origin.protocol)) {
    throw new Error('Sitemap site URL must use HTTP or HTTPS')
  }
  const codes = locales.map(locale => locale.code)
  const bases = [...new Set(paths.map(path => stripLocalePath(path)))]
  const urls = bases.flatMap((base) => codes.map((code) => {
    const path = base === '/' ? `/${code}/` : `/${code}${base}`
    const location = escapeLocation(new URL(path, origin).href)
    const alternates = [
      ...locales.map(locale => link(locale.htmlLang, escapeLocation(new URL(base === '/' ? `/${locale.code}/` : `/${locale.code}${base}`, origin).href))),
      link('x-default', escapeLocation(new URL(base === '/' ? '/en/' : `/en${base}`, origin).href)),
    ]
    return `  <url><loc>${location}</loc>\n${alternates.join('\n')}\n  </url>`
  }))
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
}

function link(hreflang: string, href: string) {
  return `    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}"/>`
}

function escapeLocation(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
}

export function renderSitemapXml(siteUrl: string, paths: readonly string[]): string {
  const origin = new URL('/', siteUrl)
  if (!['http:', 'https:'].includes(origin.protocol)) {
    throw new Error('Sitemap site URL must use HTTP or HTTPS')
  }

  const urls = paths.map((path) => {
    if (!path.startsWith('/') || path.startsWith('//')) {
      throw new Error(`Invalid sitemap path: ${path}`)
    }

    const url = new URL(path, origin)
    if (url.origin !== origin.origin) {
      throw new Error(`Sitemap path must stay on the configured site: ${path}`)
    }

    const location = url.href.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    return `  <url><loc>${location}</loc></url>`
  })

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}
