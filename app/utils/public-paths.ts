import { toolCategories } from '../data/tool-categories'
import { tools } from '../data/tools'

/** Unprefixed public routes that have a locale-prefixed equivalent. */
export const knownPublicPaths = [
  '/',
  '/pricing',
  '/privacy',
  '/terms',
  '/refund-policy',
  ...toolCategories.map(category => `/${category.slug}`),
  ...tools.map(tool => tool.url),
  '/video-tools/extract-video-frames',
  '/metadata-tools/remove-metadata',
]
