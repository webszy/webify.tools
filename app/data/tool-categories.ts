export const toolCategories = [
  { slug: 'popular-tools', name: 'Popular Tools', description: 'Quick access to the most-used tools on Webify. Fast, simple, and ready to use in your browser.' },
  { slug: 'image-tools', name: 'Image Tools', description: 'Resize, compress, crop, convert, and process images directly in your browser.' },
  { slug: 'pdf-tools', name: 'PDF Tools', description: 'Organize PDF documents, split or combine pages, and convert between PDFs and images.' },
  { slug: 'video-tools', name: 'Video Tools', description: 'Extract frames, create thumbnails, and process videos locally in your browser.' },
  { slug: 'privacy-tools', name: 'Privacy Tools', description: 'Hide sensitive information and clean private data before you share your files.' },
  { slug: 'metadata-tools', name: 'Metadata Tools', description: 'View, edit, and remove EXIF, GPS, and other metadata from your files.' },
] as const

export type ToolCategorySlug = typeof toolCategories[number]['slug']
