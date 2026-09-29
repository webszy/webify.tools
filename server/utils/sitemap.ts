export function getSitemapPaths(
  categories: readonly { slug: string }[],
  tools: readonly { url: string, indexable?: boolean }[],
): string[] {
  return [...new Set([
    '/',
    ...categories.map(category => `/${category.slug}`),
    ...tools.filter(tool => tool.indexable).map(tool => tool.url),
  ])]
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
