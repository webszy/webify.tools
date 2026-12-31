/**
 * Homepage taxonomy.
 *
 * This is a dimension of its own, independent from `ToolCategorySlug`, which
 * describes the URL / route / SEO taxonomy. A tool's URL never changes when its
 * homepage grouping changes, and the homepage MUST read `tool.homeCategory`
 * instead of inferring a group from the tool URL.
 *
 * Order is the homepage display order and is intentionally not alphabetical.
 * `all` is an aggregate filter, not a home category, so it is never stored on a tool.
 */
export const homeCategories = [
  { id: 'image', url: '/image-tools' },
  { id: 'document', url: '/document-tools' },
  { id: 'video', url: '/video-tools' },
  { id: 'audio', url: '/audio-tools' },
  { id: 'privacy', url: '/privacy-tools' },
  { id: 'others', url: null },
] as const

export type HomeCategory = typeof homeCategories[number]['id']
