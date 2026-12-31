import type { HomeCategory } from './home-categories'

export interface Tool {
  id: string
  url: string
  /** URL / route / SEO taxonomy. Independent from `homeCategory`. */
  category: string
  /** Homepage grouping. Independent from `category`, so URLs stay stable when the homepage changes. */
  homeCategory: HomeCategory
  /** Availability shared by tool cards and Dock entries. */
  status: 'ready' | 'coming'
  /** A navigable UI preview of a coming tool; it cannot process data or be indexed. */
  uiPreview?: boolean
  icon?: string
  /** Homepage Featured row placement. Homepage grouping is `homeCategory`. */
  section?: 'popular'
  badgeTone?: 'privacy' | 'video' | 'image'
  tone?: string
  /** Unset until real popularity data is available; zero is a valid count. */
  popularity?: number | null
  /** This tool processes selected files entirely on the user's device. */
  localOnly?: boolean
  /** Add a ready, indexable tool page to sitemap.xml. */
  indexable?: boolean
}

const toolDefinitions = [
  { id: 'smart-print', url: '/print-multiple-images-on-one-page', category: 'document-tools', homeCategory: 'document', status: 'ready', indexable: true, localOnly: true, icon: 'i-lucide-printer', tone: 'neutral' },
  { id: 'save-your-paper', url: '/save-your-paper', category: 'document-tools', homeCategory: 'document', status: 'ready', indexable: true, localOnly: true, icon: 'i-lucide-layers', tone: 'neutral' },
  { id: 'chinese-homework-printer', url: '/chinese-homework-printer', category: 'document-tools', homeCategory: 'document', status: 'ready', indexable: true, localOnly: true, icon: 'i-lucide-notebook-pen', tone: 'neutral' },
  { id: 'audio-trimmer', url: '/audio-trimmer', category: 'audio-tools', homeCategory: 'audio', status: 'ready', icon: 'i-lucide-audio-lines', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'video-trimmer', url: '/video-trimmer', category: 'video-tools', homeCategory: 'video', status: 'ready', icon: 'i-lucide-scissors', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'sensitive-text-redactor', url: '/privacy-tools/sensitive-text-redactor', category: 'privacy-tools', homeCategory: 'privacy', status: 'ready', indexable: true, icon: 'i-lucide-text-cursor-input', localOnly: true, tone: 'neutral' },
  { id: 'sensitive-file-redactor', url: '/privacy-tools/sensitive-file-redactor', category: 'privacy-tools', homeCategory: 'privacy', status: 'ready', indexable: true, icon: 'i-lucide-file-lock-2', localOnly: true, tone: 'neutral' },
  { id: 'document-metadata-remover', url: '/privacy-tools/document-metadata-remover', category: 'privacy-tools', homeCategory: 'privacy', status: 'ready', indexable: true, icon: 'i-lucide-file-key-2', localOnly: true, tone: 'neutral' },
  { id: 'exif-viewer', url: '/metadata-tools/exif-viewer', category: 'metadata-tools', homeCategory: 'others', status: 'ready', icon: 'i-lucide-file-search', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'video-frame-extractor', url: '/video-tools/video-frame-extractor', localOnly: true, indexable: true, category: 'video-tools', homeCategory: 'video', status: 'ready', icon: 'i-lucide-film', section: 'popular', badgeTone: 'video', tone: 'indigo' },
  { id: 'screenshot-redactor', url: '/privacy-tools/screenshot-redactor', category: 'privacy-tools', homeCategory: 'privacy', status: 'ready', icon: 'i-lucide-eye-off', localOnly: true, indexable: true, section: 'popular', badgeTone: 'privacy', tone: 'emerald' },
  { id: 'compress-image', url: '/image-tools/compress-image', indexable: true, category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-minimize-2', localOnly: true, section: 'popular', badgeTone: 'image', tone: 'blue' },
  { id: 'compress-image-to-target-size', url: '/image-tools/compress-image-to-target-size', indexable: true, category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-target', localOnly: true, tone: 'blue' },
  { id: 'remove-metadata', url: '/privacy-tools/remove-metadata', category: 'privacy-tools', homeCategory: 'privacy', status: 'ready', localOnly: true, indexable: true, icon: 'i-lucide-braces', section: 'popular', badgeTone: 'privacy', tone: 'purple' },
  { id: 'resize-image', url: '/image-tools/resize-image', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-ratio', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'convert-image', url: '/image-tools/convert-image', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-arrow-right-left', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'qr-generator', url: '/qr-generator', category: 'image-tools', homeCategory: 'image', status: 'ready', indexable: true, localOnly: true, icon: 'i-lucide-qr-code', tone: 'neutral' },
  { id: 'local-llm-hardware-calculator', url: '/local-llm-hardware-calculator', category: 'developer-tools', homeCategory: 'others', status: 'ready', indexable: true, localOnly: true, icon: 'i-lucide-memory-stick', tone: 'neutral' },
  { id: 'android-tv-debloat', url: '/android-tv-debloat', category: 'developer-tools', homeCategory: 'others', status: 'ready', indexable: true, localOnly: true, icon: 'i-lucide-tv', tone: 'neutral' },
  { id: 'face-blur', url: '/image-tools/face-blur', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-scan-face', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'palette-extractor', url: '/image-tools/palette-extractor', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-palette', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'make-picture-black-and-white', url: '/make-picture-black-and-white', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-contrast', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'sprite-normal-map-generator', url: '/image-tools/sprite-normal-map-generator', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-box', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'crop-image', url: '/image-tools/crop-image', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-crop', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'heic-to-jpg', url: '/image-tools/heic-to-jpg', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-smartphone', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'compress-image-with-pngdeer', url: '/image-tools/compress-images-with-slimdeer', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-shrink', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'png-optimizer', url: '/image-tools/png-optimizer', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-file-check', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'app-icon-alpha-remover', url: '/image-tools/app-icon-alpha-remover', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-layers', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'favicon-generator', url: '/favicon-generator', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-app-window', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'svg-optimizer', url: '/image-tools/svg-optimizer', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-code', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'svg-animation-presets', url: '/image-tools/svg-animation-presets', category: 'image-tools', homeCategory: 'image', status: 'ready', icon: 'i-lucide-play', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'merge-pdf', url: '/document-tools/merge-pdf', category: 'document-tools', homeCategory: 'document', status: 'ready', icon: 'i-lucide-files', localOnly: true, indexable: true, tone: 'indigo' },
  { id: 'split-pdf', url: '/document-tools/split-pdf', category: 'document-tools', homeCategory: 'document', status: 'ready', icon: 'i-lucide-scissors', localOnly: true, indexable: true, tone: 'indigo' },
  { id: 'pdf-to-image', url: '/document-tools/pdf-to-image', category: 'document-tools', homeCategory: 'document', status: 'ready', icon: 'i-lucide-file-image', localOnly: true, indexable: true, tone: 'indigo' },
  { id: 'image-to-pdf', url: '/document-tools/image-to-pdf', category: 'document-tools', homeCategory: 'document', status: 'ready', icon: 'i-lucide-images', localOnly: true, indexable: true, tone: 'indigo' },
  { id: 'document-viewer', url: '/document-tools/document-viewer', category: 'document-tools', homeCategory: 'document', status: 'ready', icon: 'i-lucide-file-text', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'markdown-to-html', url: '/document-tools/markdown-to-html', category: 'document-tools', homeCategory: 'document', status: 'ready', icon: 'i-lucide-file-code-2', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'document-field-extractor', url: '/document-tools/document-field-extractor', category: 'document-tools', homeCategory: 'document', status: 'ready', icon: 'i-lucide-list-checks', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'word-counter', url: '/text-tools/word-counter', category: 'text-tools', homeCategory: 'others', status: 'ready', icon: 'i-lucide-type', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'file-text-count', url: '/text-tools/file-text-count', category: 'text-tools', homeCategory: 'others', status: 'ready', icon: 'i-lucide-file-type-2', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'video-thumbnail', url: '/video-tools/video-thumbnail', category: 'video-tools', homeCategory: 'video', status: 'ready', icon: 'i-lucide-image', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'video-contact-sheet', url: '/video-tools/video-contact-sheet', category: 'video-tools', homeCategory: 'video', status: 'ready', icon: 'i-lucide-layout-grid', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'video-mute', url: '/video-tools/video-mute', category: 'video-tools', homeCategory: 'video', status: 'ready', icon: 'i-lucide-volume-x', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'increase-video-volume', url: '/video-tools/increase-video-volume', category: 'video-tools', homeCategory: 'video', status: 'ready', icon: 'i-lucide-volume-2', localOnly: true, indexable: true, tone: 'neutral' },
  { id: 'decrease-video-volume', url: '/video-tools/decrease-video-volume', category: 'video-tools', homeCategory: 'video', status: 'ready', icon: 'i-lucide-volume-1', localOnly: true, indexable: true, tone: 'neutral' },
] as const satisfies readonly Tool[]

export type ToolId = typeof toolDefinitions[number]['id']
// Keep IDs literal while retaining the public availability contract, including
// when the last planned tool becomes ready and no current entry is "coming".
export const tools: readonly (Tool & { id: ToolId })[] = toolDefinitions

export function canOpenTool(tool: Pick<Tool, 'status' | 'uiPreview'>): boolean {
  return tool.status === 'ready' || tool.uiPreview === true
}
