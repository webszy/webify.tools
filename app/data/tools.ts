export interface Tool {
  id: string
  url: string
  category: string
  /** Availability shared by tool cards and Dock entries. */
  status: 'ready' | 'coming'
  icon?: string
  section?: string
  badgeTone?: 'privacy' | 'video' | 'image'
  tone?: string
  /** Unset until real popularity data is available; zero is a valid count. */
  popularity?: number | null
  /** This tool processes selected files entirely on the user's device. */
  localOnly?: boolean
  /** Add a ready, indexable tool page to sitemap.xml. */
  indexable?: boolean
}

export const tools = [
  { id: 'exif-viewer', url: '/metadata-tools/exif-viewer', category: 'metadata-tools', status: 'ready', icon: 'i-lucide-file-search', localOnly: true, indexable: true, section: 'metadata', tone: 'neutral' },
  { id: 'video-frame-extractor', url: '/video-tools/video-frame-extractor', localOnly: true, indexable: true, category: 'video-tools', status: 'ready', icon: 'i-lucide-film', section: 'popular', badgeTone: 'video', tone: 'indigo' },
  { id: 'screenshot-redactor', url: '/privacy-tools/screenshot-redactor', category: 'privacy-tools', status: 'ready', icon: 'i-lucide-eye-off', localOnly: true, indexable: true, section: 'popular', badgeTone: 'privacy', tone: 'emerald' },
  { id: 'compress-image', url: '/image-tools/compress-image', indexable: true, category: 'image-tools', status: 'ready', icon: 'i-lucide-minimize-2', localOnly: true, section: 'popular', badgeTone: 'image', tone: 'blue' },
  { id: 'remove-metadata', url: '/privacy-tools/remove-metadata', category: 'privacy-tools', status: 'ready', localOnly: true, indexable: true, icon: 'i-lucide-braces', section: 'popular', badgeTone: 'privacy', tone: 'purple' },
  { id: 'resize-image', url: '/image-tools/resize-image', category: 'image-tools', status: 'ready', icon: 'i-lucide-ratio', localOnly: true, indexable: true, section: 'image', tone: 'neutral' },
  { id: 'convert-image', url: '/image-tools/convert-image', category: 'image-tools', status: 'ready', icon: 'i-lucide-arrow-right-left', localOnly: true, indexable: true, section: 'image', tone: 'neutral' },
  { id: 'crop-image', url: '/image-tools/crop-image', category: 'image-tools', status: 'coming', icon: 'i-lucide-crop', section: 'image', tone: 'neutral' },
  { id: 'heic-to-jpg', url: '/image-tools/heic-to-jpg', category: 'image-tools', status: 'ready', icon: 'i-lucide-smartphone', localOnly: true, indexable: true, section: 'image', tone: 'neutral' },
  { id: 'png-optimizer', url: '/image-tools/png-optimizer', category: 'image-tools', status: 'ready', icon: 'i-lucide-file-check', localOnly: true, indexable: true, section: 'image', tone: 'neutral' },
  { id: 'svg-optimizer', url: '/image-tools/svg-optimizer', category: 'image-tools', status: 'coming', icon: 'i-lucide-code', section: 'image', tone: 'neutral' },
  { id: 'merge-pdf', url: '/document-tools/merge-pdf', category: 'document-tools', status: 'ready', icon: 'i-lucide-files', localOnly: true, indexable: true, section: 'document', tone: 'indigo' },
  { id: 'split-pdf', url: '/document-tools/split-pdf', category: 'document-tools', status: 'ready', icon: 'i-lucide-scissors', localOnly: true, indexable: true, section: 'document', tone: 'indigo' },
  { id: 'document-viewer', url: '/document-tools/document-viewer', category: 'document-tools', status: 'ready', icon: 'i-lucide-file-text', localOnly: true, indexable: true, section: 'document', tone: 'neutral' },
  { id: 'word-counter', url: '/text-tools/word-counter', category: 'text-tools', status: 'ready', icon: 'i-lucide-type', localOnly: true, indexable: true, section: 'text', tone: 'neutral' },
  { id: 'file-text-count', url: '/text-tools/file-text-count', category: 'text-tools', status: 'ready', icon: 'i-lucide-file-type-2', localOnly: true, indexable: true, section: 'text', tone: 'neutral' },
  { id: 'video-thumbnail', url: '/video-tools/video-thumbnail', category: 'video-tools', status: 'coming', icon: 'i-lucide-image', section: 'video', tone: 'neutral' },
  { id: 'video-contact-sheet', url: '/video-tools/video-contact-sheet', category: 'video-tools', status: 'coming', icon: 'i-lucide-layout-grid', section: 'video', tone: 'neutral' },
  { id: 'video-mute', url: '/video-tools/video-mute', category: 'video-tools', status: 'coming', icon: 'i-lucide-volume-x', section: 'video', tone: 'neutral' },
] as const satisfies readonly Tool[]

export type ToolId = typeof tools[number]['id']
