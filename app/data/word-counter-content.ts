import { isSupportedLocale, type Locale } from '../config/locales'

/**
 * Long-form copy for the Text Word Counter page.
 *
 * English is the source. Simplified Chinese is authored alongside it; every
 * other site language falls back to English through `wordCounterCopy()`, the
 * same pattern `siteConfig.projects` uses for per-locale copy. Only the tool and
 * category registry entries live in the i18n catalogs, because those have to
 * exist in every catalog to keep the shared key set intact.
 */

/** Metrics rendered as small cards. Total Words, Characters and Reading Time have their own emphasis. */
export type WordCounterMetricKey = 'chineseCharacters' | 'englishWords' | 'charactersWithoutSpaces' | 'sentences' | 'paragraphs' | 'lines'

export const WORD_COUNTER_METRIC_KEYS = [
  'chineseCharacters',
  'englishWords',
  'charactersWithoutSpaces',
  'sentences',
  'paragraphs',
  'lines',
] as const satisfies readonly WordCounterMetricKey[]

export interface WordCounterMetricCopy {
  label: string
  hint: string
}

export interface WordCounterFaqItem {
  question: string
  answer: string
}

export interface WordCounterContent {
  editorLabel: string
  placeholder: string
  paste: string
  copy: string
  copied: string
  clear: string
  pasteFailed: string
  copyFailed: string
  statsTitle: string
  totalLabel: string
  totalHint: string
  charactersLabel: string
  readingTimeLabel: string
  readingTimeUnderMinute: string
  readingTimeMinutes: string
  metrics: Record<WordCounterMetricKey, WordCounterMetricCopy>
  totalNote: string
  readingTimeNote: string
  howToTitle: string
  howToSteps: readonly string[]
  howItWorksTitle: string
  howItWorksParagraphs: readonly string[]
  faqTitle: string
  faqItems: readonly WordCounterFaqItem[]
  relatedTitle: string
}

export const wordCounterContent: { en: WordCounterContent } & Partial<Record<Exclude<Locale, 'en'>, WordCounterContent>> = {
  en: {
    editorLabel: 'Text to count',
    placeholder: 'Type or paste text here. Counting starts as you type.',
    paste: 'Paste',
    copy: 'Copy',
    copied: 'Copied',
    clear: 'Clear',
    pasteFailed: 'Your browser blocked clipboard access. Paste with ⌘V or Ctrl+V instead.',
    copyFailed: 'Your browser blocked clipboard access. Select the text and copy it manually.',
    statsTitle: 'Text statistics',
    totalLabel: 'Total Words',
    totalHint: 'Chinese characters + English words + numbers',
    charactersLabel: 'Characters',
    readingTimeLabel: 'Reading Time',
    readingTimeUnderMinute: '< 1 min',
    readingTimeMinutes: '{count} min',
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
    howToTitle: 'How to Use',
    howToSteps: [
      'Type or paste your text into the editor on the left.',
      'Every statistic updates as you type. There is no submit button.',
      'Read Total Words and Characters first, then the smaller cards for detail.',
      'Use Copy for the original text, or Clear to start over.',
    ],
    howItWorksTitle: 'How Word Counting Works',
    howItWorksParagraphs: [
      'Total Words adds three groups: Chinese characters, English words, and numbers. The groups are counted separately, so nothing is counted twice. “Hello 世界” has 1 English word and 2 Chinese characters, for a total of 3.',
      'Chinese characters: every Han character counts as one, in simplified or traditional form. Chinese punctuation such as 。，！ is not counted.',
      'English words: text is split on whitespace. Contractions and hyphenated words stay single words, so don\'t is 1 word and state-of-the-art is 1 word.',
      'Numbers: each number or decimal, such as 2026 or 3.50, counts as one item. Numbers are part of Total Words but are not English words, so 3.50 is a total of 1.',
      'Characters: visible characters are counted as Unicode grapheme clusters, so a combined emoji or an accented letter is one character. Characters includes spaces, tabs, and line breaks; Characters Without Spaces removes all of them.',
      'Sentences, paragraphs, and lines: sentences end with . ! ? … 。！？ and repeated marks count once. Paragraphs are blocks separated by a blank line, and lines follow the real line breaks, including empty lines.',
      'Reading time: English words are estimated at 200 words per minute and Chinese characters at 300 characters per minute. Mixed text adds both estimates together.',
    ],
    faqTitle: 'FAQ',
    faqItems: [
      {
        question: 'How are words counted in mixed Chinese and English text?',
        answer: 'Total Words adds Chinese characters, English words, and numbers together. “Hello 世界” is 1 English word plus 2 Chinese characters, for a total of 3. No item is counted twice.',
      },
      {
        question: 'Are numbers counted as words?',
        answer: 'Numbers count as their own item. “2026” and “3.50” each add 1 to Total Words, and they are reported separately from English Words.',
      },
      {
        question: 'Are emoji and special characters counted?',
        answer: 'Characters are counted as Unicode grapheme clusters. A combined emoji such as 👨‍👩‍👧‍👦 counts as one character, and a letter with a combining accent also counts as one.',
      },
      {
        question: 'Is my text uploaded or saved?',
        answer: 'No. Your text stays in this browser tab and is counted on your device. It is not sent to a server, written to storage, or added to analytics.',
      },
      {
        question: 'How is reading time estimated?',
        answer: 'English words are estimated at 200 words per minute and Chinese characters at 300 characters per minute. Mixed text adds both estimates. Anything under a minute shows as < 1 min.',
      },
    ],
    relatedTitle: 'Related Tools',
  },
  'zh-cn': {
    editorLabel: '待统计文本',
    placeholder: '在此输入或粘贴文本，输入时自动统计。',
    paste: '粘贴',
    copy: '复制',
    copied: '已复制',
    clear: '清空',
    pasteFailed: '浏览器拒绝了剪贴板访问，请改用 ⌘V 或 Ctrl+V 粘贴。',
    copyFailed: '浏览器拒绝了剪贴板访问，请手动选中文本后复制。',
    statsTitle: '统计结果',
    totalLabel: '总字数',
    totalHint: '中文汉字 + 英文单词 + 数字项',
    charactersLabel: '字符数',
    readingTimeLabel: '预计阅读时间',
    readingTimeUnderMinute: '< 1 分钟',
    readingTimeMinutes: '{count} 分钟',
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
    howToTitle: '如何使用',
    howToSteps: [
      '在左侧文本框中输入或粘贴文本。',
      '输入时所有数据会自动更新，不需要点击提交。',
      '先看总字数和字符数，再看下方各项细分统计。',
      '需要时用“复制”复制原始文本，或用“清空”重新开始。',
    ],
    howItWorksTitle: '统计规则说明',
    howItWorksParagraphs: [
      '总字数由三部分组成：中文汉字、英文单词和数字项。三类分别统计，互不重复。例如 “Hello 世界” 有 1 个英文单词、2 个汉字，总字数为 3。',
      '中文汉字：每个汉字计为一个字，简体和繁体都支持。中文标点（如 。，！）不计入字数。',
      '英文单词：按空白字符切分。缩写和连字符词算作一个单词，例如 don\'t 计为 1 个词，state-of-the-art 计为 1 个词。',
      '数字项：每个连续数字或小数（如 2026、3.50）计为 1 个数字项。数字项计入总字数，但不计入英文单词，因此 3.50 的总字数为 1。',
      '字符数：按 Unicode 字形簇统计可见字符，一个组合 emoji 或带组合重音的字母都算 1 个字符。字符数包含空格、Tab 和换行，不含空格字符数会排除全部空白字符。',
      '句子、段落与行：句子以 . ! ? … 。！？ 结尾，连续句末标点只计一次。段落按空行分隔的非空文本块统计；行数按实际换行统计，包含空行。',
      '阅读时间：英文按每分钟 200 个单词、中文按每分钟 300 个汉字估算，中英混排时两部分相加。',
    ],
    faqTitle: '常见问题',
    faqItems: [
      {
        question: '中英文混排时字数是怎么统计的？',
        answer: '总字数会把中文汉字、英文单词和数字项相加。例如 “Hello 世界” 是 1 个英文单词加 2 个汉字，总字数为 3，不会重复计数。',
      },
      {
        question: '数字算不算单词？',
        answer: '数字单独作为数字项统计。“2026” 和 “3.50” 各计 1 个数字项并计入总字数，但不会计入英文单词。',
      },
      {
        question: 'emoji 和特殊字符如何统计？',
        answer: '字符数按 Unicode 字形簇统计，👨‍👩‍👧‍👦 这样的组合 emoji 计为 1 个字符，带组合重音的字母也计为 1 个字符。',
      },
      {
        question: '我的文本会上传或被保存吗？',
        answer: '不会。文本只留在当前浏览器标签页中，并在你的设备上完成统计；不会发送到服务器，不会写入本地存储，也不会进入分析数据。',
      },
      {
        question: '阅读时间是怎么估算的？',
        answer: '英文按每分钟 200 个单词、中文按每分钟 300 个汉字估算，中英混排时两部分相加。不足一分钟显示为 < 1 分钟。',
      },
    ],
    relatedTitle: '相关工具',
  },
}

/** English is the fallback for every locale without authored copy. */
export function wordCounterCopy(locale: string): WordCounterContent {
  if (isSupportedLocale(locale) && locale !== 'en') {
    const localized = wordCounterContent[locale]
    if (localized) return localized
  }
  return wordCounterContent.en
}

/**
 * Reading-time label from the engine's seconds value. Empty or punctuation-only text stays `0`.
 *
 * The parameter only requires the two reading-time strings, so the File Word
 * Counter reuses this formatter without adopting the whole page copy contract.
 */
export function readingTimeLabel(
  content: Pick<WordCounterContent, 'readingTimeUnderMinute' | 'readingTimeMinutes'>,
  readingSeconds: number,
): string {
  if (readingSeconds <= 0) return '0'
  if (readingSeconds < 60) return content.readingTimeUnderMinute
  const minutes = Math.max(1, Math.round(readingSeconds / 60))
  return content.readingTimeMinutes.replace('{count}', String(minutes))
}
