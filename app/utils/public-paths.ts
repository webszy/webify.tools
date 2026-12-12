import { toolCategories } from '../data/tool-categories'
import { tools } from '../data/tools'
import { legacyToolRedirects } from './legacy-document-redirects'
import { stripLocalePath } from './locale'

const indexableContentPaths = ['/', '/privacy', '/terms', '/about', '/faq', '/changelog', '/mcp']

/** Shared eligibility for sitemap entries and language alternates. */
export function getIndexablePublicPaths(
  categories: readonly { slug: string }[],
  registeredTools: readonly { url: string, status: 'ready' | 'coming', indexable?: boolean }[],
): string[] {
  return [...new Set([
    ...indexableContentPaths,
    ...categories.map(category => `/${category.slug}`),
    ...registeredTools.filter(tool => tool.status === 'ready' && tool.indexable).map(tool => tool.url),
  ])]
}

const indexablePublicPaths = new Set(getIndexablePublicPaths(toolCategories, tools))

export function isIndexablePublicPath(path: string): boolean {
  const pathname = stripLocalePath(path.split(/[?#]/)[0] || '/')
  return indexablePublicPaths.has(pathname.replace(/\/+$/, '') || '/')
}

/** Unprefixed public routes that have a locale-prefixed equivalent. */
export const knownPublicPaths = [
  ...indexableContentPaths,
  '/refund-policy',
  ...toolCategories.map(category => `/${category.slug}`),
  ...tools.map(tool => tool.url),
  ...legacyToolRedirects.map(redirect => redirect.path),
]
