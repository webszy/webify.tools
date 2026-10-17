import { isSupportedLocale, type Locale } from '../config/locales'
import type { TextStatsMetricKey } from '../processing/text-stats/types'

/**
 * Long-form copy for the File Word Counter page.
 *
 * English is the source and Simplified Chinese is authored alongside it; other
 * site languages fall back to English through `fileTextCountCopy()`, exactly as
 * `word-counter-content.ts` does. The tool's registry and SEO entries live in
 * the i18n catalogs instead, because every catalog has to carry those keys.
 */

/** Statistics rendered as small detail cards. */
export const FILE_TEXT_METRIC_KEYS = [
  'chineseCharacters',
  'englishWords',
  'charactersWithoutSpaces',
  'sentences',
  'paragraphs',
  'lines',
] as const satisfies readonly TextStatsMetricKey[]

export type FileTextMetricKey = typeof FILE_TEXT_METRIC_KEYS[number]

export interface FileTextCountMetricCopy {
  label: string
  hint: string
}

export interface FileTextCountFaqItem {
  question: string
  answer: string
}

export interface FileTextCountContent {
  drop: string
  formats: string
  reading: string
  extracting: string
  counting: string
  workspaceTitle: string
  fileInfoTitle: string
  sizeLabel: string
  replace: string
  reset: string
  statsTitle: string
  totalLabel: string
  totalHint: string
  charactersLabel: string
  readingTimeLabel: string
  readingTimeUnderMinute: string
  readingTimeMinutes: string
  pagesLabel: string
  metrics: Record<FileTextMetricKey, FileTextCountMetricCopy>
  totalNote: string
  readingTimeNote: string
  privacyNote: string
  howToTitle: string
  howToSteps: readonly string[]
  howItWorksTitle: string
  howItWorksParagraphs: readonly string[]
  faqTitle: string
  faqItems: readonly FileTextCountFaqItem[]
  relatedTitle: string
}

export const fileTextCountContent: { en: FileTextCountContent } & Partial<Record<Exclude<Locale, 'en'>, FileTextCountContent>> = {
  en: {
    drop: 'Drop your file here',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: 'Reading file…',
    extracting: 'Extracting text…',
    counting: 'Counting words…',
    workspaceTitle: 'File word count workspace',
    fileInfoTitle: 'File',
    sizeLabel: 'File size',
    replace: 'Choose another file',
    reset: 'Reset',
    statsTitle: 'Text statistics',
    totalLabel: 'Total Words',
    totalHint: 'Chinese characters + English words + numbers',
    charactersLabel: 'Characters',
    readingTimeLabel: 'Reading Time',
    readingTimeUnderMinute: '< 1 min',
    readingTimeMinutes: '{count} min',
    pagesLabel: 'Pages',
    metrics: {
      chineseCharacters: { label: 'Chinese Characters', hint: 'One per Han character' },
      englishWords: { label: 'English Words', hint: 'Contractions and hyphens stay one word' },
      charactersWithoutSpaces: { label: 'Characters Without Spaces', hint: 'All whitespace removed' },
      sentences: { label: 'Sentences', hint: '. ! ? … 。！？' },
      paragraphs: { label: 'Paragraphs', hint: 'Split by a blank line' },
      lines: { label: 'Lines', hint: 'Empty lines included' },
    },
    totalNote: 'Total Words adds Chinese characters, English words, and numbers. Each item is counted once, so mixed text is never double counted.',
    readingTimeNote: 'Estimated at 200 English words or 300 Chinese characters per minute.',
    privacyNote: 'Your file is read and counted in this browser tab. It is never uploaded, stored, or sent to analytics.',
    howToTitle: 'How to Use',
    howToSteps: [
      'Choose a PDF, DOC, DOCX, TXT, or Markdown file, or drop it onto the upload area.',
      'The file is parsed in your browser and the statistics appear automatically. There is no submit button.',
      'Read Total Words and Characters first, then the smaller cards for detail. PDFs also show their page count.',
      'Use Choose another file to count a different document, or Reset to start over.',
    ],
    howItWorksTitle: 'How File Word Counting Works',
    howItWorksParagraphs: [
      'The file is turned into plain text on your device, then handed to the same counting engine the Text Word Counter uses. The two tools therefore report identical numbers for identical text.',
      'PDF: the text layer of every page is extracted. A scanned or image-only PDF has no text layer, so the tool reports that instead of showing 0 words. OCR is not included.',
      'DOCX: document text is extracted, keeping paragraphs, headings, list items, table cell text, and links. Fonts, colours, sizes, and layout are ignored because they do not affect the word count.',
      'DOC (Word 97–2003): the legacy binary format is read directly, including text stored as Windows-1252 or UTF-16. Text marked as deleted by tracked changes is left out.',
      'Markdown: syntax is removed so only readable text is counted. "# Hello" counts as Hello, **bold** counts as bold, and link labels are counted without their URLs.',
      'TXT: the file is read as UTF-8, including a byte order mark, and Windows, macOS, and Unix line endings are handled the same way.',
      'Words, characters, sentences, paragraphs, lines, and reading time all come from the shared engine, so the rules match the Text Word Counter exactly.',
    ],
    faqTitle: 'FAQ',
    faqItems: [
      {
        question: 'Are my files uploaded to a server?',
        answer: 'No. The file is read in your browser and the text is counted on your device. Nothing is uploaded, stored, or sent to analytics — not even the file name.',
      },
      {
        question: 'Why does my scanned PDF show an error instead of 0 words?',
        answer: 'A scanned PDF is a picture of text, not text. This version has no OCR, so there is nothing to count. Reporting 0 words would be misleading, so the page explains that no text layer was found.',
      },
      {
        question: 'Does the File Word Counter give the same numbers as the Text Word Counter?',
        answer: 'Yes. Both tools call the same counting engine. If you paste the same text into the Text Word Counter and upload a TXT file with that text here, every statistic matches.',
      },
      {
        question: 'Are Chinese and English counted the same way?',
        answer: 'Yes. Total Words adds Chinese characters, English words, and numbers together, counting each item once, so mixed Chinese and English text is never double counted.',
      },
      {
        question: 'Which file formats are supported?',
        answer: 'PDF, DOC, DOCX, TXT, and Markdown. Password-protected PDFs, DOC files, and DOCX files are not supported yet, and other formats are rejected with a clear message.',
      },
      {
        question: 'Does Markdown syntax count as words?',
        answer: 'No. Heading marks, list bullets, emphasis markers, code fences, and link targets are stripped before counting, so only the text a reader sees is counted.',
      },
    ],
    relatedTitle: 'Related Tools',
  },
  'zh-cn': {
    drop: '把文件拖到这里',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: '正在读取文件…',
    extracting: '正在提取文字…',
    counting: '正在统计字数…',
    workspaceTitle: '文件字数统计工作区',
    fileInfoTitle: '文件信息',
    sizeLabel: '文件大小',
    replace: '重新选择文件',
    reset: '重置',
    statsTitle: '统计结果',
    totalLabel: '总字数',
    totalHint: '中文汉字 + 英文单词 + 数字项',
    charactersLabel: '字符数',
    readingTimeLabel: '预计阅读时间',
    readingTimeUnderMinute: '< 1 分钟',
    readingTimeMinutes: '{count} 分钟',
    pagesLabel: '页数',
    metrics: {
      chineseCharacters: { label: '中文汉字', hint: '每个汉字计为一个字' },
      englishWords: { label: '英文单词', hint: '缩写与连字符词计为一个' },
      charactersWithoutSpaces: { label: '不含空格字符数', hint: '排除全部空白字符' },
      sentences: { label: '句子数', hint: '. ! ? … 。！？' },
      paragraphs: { label: '段落数', hint: '以空行分隔' },
      lines: { label: '行数', hint: '包含空行' },
    },
    totalNote: '总字数 = 中文汉字数 + 英文单词数 + 数字项数，每一项只统计一次，中英混排不会重复计数。',
    readingTimeNote: '按英文每分钟 200 个单词、中文每分钟 300 个汉字估算。',
    privacyNote: '文件仅在当前浏览器标签页中读取和统计，不会上传、不会保存，也不会发送到分析服务。',
    howToTitle: '如何使用',
    howToSteps: [
      '选择或拖入 PDF、DOC、DOCX、TXT 或 Markdown 文件。',
      '文件会在浏览器中解析，统计结果自动显示，不需要点击提交。',
      '先看总字数和字符数，再看下方各项细分统计；PDF 还会显示页数。',
      '需要统计其他文件时点击“重新选择文件”，或点击“重置”重新开始。',
    ],
    howItWorksTitle: '文件字数统计说明',
    howItWorksParagraphs: [
      '文件会在你的设备上转换为纯文本，然后交给与“在线字数统计器”相同的统计引擎，因此相同文本在两个工具中的结果完全一致。',
      'PDF：逐页提取文字层。扫描件或纯图片 PDF 没有文字层，工具会明确提示，而不是显示 0 个字；本版本不包含 OCR。',
      'DOCX：提取文档正文，保留段落、标题、列表项、表格单元格文字和链接。字体、颜色、字号和版式会被忽略，因为它们不影响字数。',
      'DOC（Word 97–2003）：直接解析旧版二进制格式，同时支持 Windows-1252 与 UTF-16 存储的文字，并排除修订记录中被删除的内容。',
      'Markdown：先去掉语法再统计，只统计可读文字。“# Hello” 按 Hello 统计，“**粗体**” 按 粗体 统计，链接只统计文字不统计网址。',
      'TXT：按 UTF-8 读取（包含 BOM），Windows、macOS 和 Unix 三种换行符的处理结果一致。',
      '字数、字符数、句子、段落、行数和阅读时间全部来自共享统计引擎，规则与“在线字数统计器”完全相同。',
    ],
    faqTitle: '常见问题',
    faqItems: [
      {
        question: '我的文件会被上传到服务器吗？',
        answer: '不会。文件只在浏览器中读取，并在你的设备上完成统计；不会上传、不会保存，也不会进入分析数据，连文件名都不会外传。',
      },
      {
        question: '为什么扫描版 PDF 显示错误，而不是 0 个字？',
        answer: '扫描版 PDF 本质是文字的图片，不是文字。本版本不包含 OCR，没有可统计的内容，显示 0 个字会产生误导，因此页面会明确说明没有找到文字层。',
      },
      {
        question: '文件字数统计和在线字数统计器的结果一致吗？',
        answer: '一致。两个工具调用同一个统计引擎。把同样的文本粘贴到在线字数统计器，再上传内容相同的 TXT 文件，所有统计项都完全相同。',
      },
      {
        question: '中文和英文的统计方式一样吗？',
        answer: '一样。总字数会把中文汉字、英文单词和数字项相加，每一项只计一次，因此中英混排不会重复计数。',
      },
      {
        question: '支持哪些文件格式？',
        answer: '支持 PDF、DOC、DOCX、TXT 和 Markdown。受密码保护的 PDF、DOC、DOCX 暂不支持，其他格式会给出明确提示。',
      },
      {
        question: 'Markdown 的语法符号会被算作文字吗？',
        answer: '不会。标题符号、列表符号、强调符号、代码块围栏和链接地址都会在统计前去掉，只统计读者真正看到的文字。',
      },
    ],
    relatedTitle: '相关工具',
  },
}

/** English is the fallback for every locale without authored copy. */
export function fileTextCountCopy(locale: string): FileTextCountContent {
  if (isSupportedLocale(locale) && locale !== 'en') {
    const localized = fileTextCountContent[locale]
    if (localized) return localized
  }
  return fileTextCountContent.en
}
