export const toolCategories = [
  { slug: 'popular-tools' },
  { slug: 'image-tools' },
  { slug: 'document-tools' },
  { slug: 'text-tools' },
  { slug: 'video-tools' },
  { slug: 'audio-tools' },
  { slug: 'privacy-tools' },
  { slug: 'metadata-tools' },
  { slug: 'developer-tools' },
] as const

export type ToolCategorySlug = typeof toolCategories[number]['slug']
