export type ChangeType = 'new' | 'improved' | 'fixed'

export interface ChangelogEntry {
  id: string
  date: string
  title: string
  titleKey?: string
  description?: string
  descriptionKey?: string
  url: string
  type: ChangeType
}

export const changelogEntries: readonly ChangelogEntry[] = [
  {
    id: 'heic-to-jpg-story',
    date: '2026-12-10',
    title: 'Added the story behind HEIC to JPG',
    titleKey: 'changelog.heicToJpgStory',
    description: 'Why iPhone photos sometimes run into compatibility issues, and why converting them shouldn\'t require uploading them to a server.',
    descriptionKey: 'changelog.heicToJpgStoryDescription',
    url: '/image-tools/heic-to-jpg',
    type: 'improved',
  },
  {
    id: 'app-icon-alpha-remover-story',
    date: '2026-12-09',
    title: 'Added the story behind App Icon Alpha Remover',
    titleKey: 'changelog.appIconAlphaRemoverStory',
    description: 'Learn why a perfectly opaque app icon can still cause an alpha channel error, and why we built a dedicated tool to fix it.',
    descriptionKey: 'changelog.appIconAlphaRemoverStoryDescription',
    url: '/image-tools/app-icon-alpha-remover',
    type: 'improved',
  },
  {
    id: 'target-size-one-tool-one-story',
    date: '2026-12-06',
    title: 'Read the story behind Compress Image to Target Size',
    titleKey: 'changelog.targetSizeStory',
    url: '/image-tools/compress-image-to-target-size',
    type: 'improved',
  },
  {
    id: 'compress-image-to-target-size-review-fixes',
    date: '2026-12-06',
    title: 'Keep target-size compression results across language changes and show accurate file-size increases',
    titleKey: 'changelog.targetSizeCompressionFix',
    url: '/image-tools/compress-image-to-target-size',
    type: 'fixed',
  },
  {
    id: 'compress-image-to-target-size-v0-1',
    date: '2026-12-05',
    title: 'Compress Image to Target Size',
    titleKey: 'tools.compress-image-to-target-size.name',
    url: '/image-tools/compress-image-to-target-size',
    type: 'new',
  },
  {
    id: 'document-field-extractor-v0-1',
    date: '2026-11-20',
    title: 'Document Field Extractor',
    titleKey: 'tools.document-field-extractor.name',
    url: '/document-tools/document-field-extractor',
    type: 'new',
  },
  {
    id: 'markdown-to-html-v0-1',
    date: '2026-11-20',
    title: 'Markdown to HTML Converter',
    titleKey: 'tools.markdown-to-html.content.heading',
    url: '/document-tools/markdown-to-html',
    type: 'new',
  },
  {
    id: 'favicon-generator',
    date: '2026-11-20',
    title: 'Favicon Generator',
    titleKey: 'tools.favicon-generator.name',
    url: '/favicon-generator',
    type: 'new',
  },
  {
    id: 'svg-animation-presets-v0-1',
    date: '2026-11-20',
    title: 'SVG Animation Presets',
    titleKey: 'tools.svg-animation-presets.name',
    url: '/image-tools/svg-animation-presets',
    type: 'new',
  },
  {
    id: 'qr-generator-v0-1',
    date: '2026-11-20',
    title: 'QR Generator',
    titleKey: 'tools.qr-generator.name',
    url: '/qr-generator',
    type: 'new',
  },
  {
    id: 'local-llm-hardware-calculator-v0-2',
    date: '2026-11-20',
    title: 'Local LLM Hardware Calculator',
    titleKey: 'tools.local-llm-hardware-calculator.name',
    url: '/local-llm-hardware-calculator',
    type: 'new',
  },
  {
    id: 'android-tv-debloat-v0-1',
    date: '2026-11-20',
    title: 'Android TV Debloat v0.1',
    titleKey: 'tools.android-tv-debloat.name',
    url: '/android-tv-debloat',
    type: 'new',
  },
  {
    id: 'face-blur-launch',
    date: '2026-11-20',
    title: 'Face Blur',
    titleKey: 'tools.face-blur.name',
    url: '/image-tools/face-blur',
    type: 'new',
  },
  {
    id: 'sprite-normal-map-generator-launch',
    date: '2026-11-20',
    title: 'Sprite Normal Map Generator',
    titleKey: 'tools.sprite-normal-map-generator.name',
    url: '/image-tools/sprite-normal-map-generator',
    type: 'new',
  },
  {
    id: 'palette-extractor-launch',
    date: '2026-11-21',
    title: 'Palette Extractor',
    titleKey: 'tools.palette-extractor.name',
    url: '/image-tools/palette-extractor',
    type: 'new',
  },
  {
    id: 'image-to-pdf-launch',
    date: '2026-11-21',
    title: 'Image to PDF',
    titleKey: 'tools.image-to-pdf.name',
    url: '/document-tools/image-to-pdf',
    type: 'new',
  },
  {
    id: 'pdf-to-image-launch',
    date: '2026-11-21',
    title: 'PDF to Image',
    titleKey: 'tools.pdf-to-image.name',
    url: '/document-tools/pdf-to-image',
    type: 'new',
  },
  {
    id: 'smart-print-launch',
    date: '2026-11-13',
    title: 'Print Multiple Images on One Page',
    titleKey: 'tools.smart-print.name',
    url: '/print-multiple-images-on-one-page',
    type: 'new',
  },
  {
    id: 'save-your-paper-launch',
    date: '2026-11-19',
    title: 'Save Paper When Printing Images',
    titleKey: 'tools.save-your-paper.name',
    url: '/save-your-paper',
    type: 'new',
  },
  {
    id: 'chinese-homework-printer-launch',
    date: '2026-11-19',
    title: 'Print Chinese Homework Photos',
    titleKey: 'tools.chinese-homework-printer.name',
    url: '/chinese-homework-printer',
    type: 'new',
  },
]
