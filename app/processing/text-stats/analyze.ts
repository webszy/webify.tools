import {
  CHINESE_CHARACTERS_PER_MINUTE,
  EMPTY_TEXT_STATS,
  ENGLISH_WORDS_PER_MINUTE,
  type GraphemeSegmenter,
  type TextStats,
  type TextStatsOptions,
} from './types'

/** One Han character is one word, in simplified or traditional form. Chinese punctuation is not Han. */
const HAN_CHARACTER = /\p{Script=Han}/gu
/**
 * Latin words keep internal apostrophes (`don't`, `don’t`) and internal hyphens
 * (`state-of-the-art`). Dashes such as `–` and `—` are separators, not joiners.
 */
const LATIN_WORD = /\p{Script=Latin}[\p{Script=Latin}\p{M}]*(?:['\u2019\u02BC\u2010\u2011-]\p{Script=Latin}[\p{Script=Latin}\p{M}]*)*/gu
/** `2026`, `3.50`, `1,234`. Each run of digits is a single numeric token. */
const NUMERIC_TOKEN = /\d+(?:[.,]\d+)*/g
/** A grapheme cluster that is entirely Unicode whitespace. */
const WHITESPACE_CLUSTER = /^\p{White_Space}+$/u
const WHITESPACE_CHARACTER = /\p{White_Space}/u
const DIGIT = /\d/
/** A blank-line separator: two line feeds with only spaces or tabs between them. */
const PARAGRAPH_BREAK = /\n[ \t]*\n/
/** Sentence-ending marks for English and Chinese. Runs of them count once. */
const SENTENCE_END = new Set(['.', '!', '?', '…', '。', '！', '？', '．', '‼', '⁇', '⁈', '⁉'])

let sharedSegmenter: GraphemeSegmenter | null | undefined

/**
 * `Intl.Segmenter` is created once and reused: constructing it per keystroke is
 * the most expensive part of analysing long text.
 */
function defaultSegmenter(): GraphemeSegmenter | null {
  if (sharedSegmenter !== undefined) return sharedSegmenter
  sharedSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null
  return sharedSegmenter
}

/**
 * Visible characters. Prefers `Intl.Segmenter` so emoji sequences, flags and
 * combining marks count as one. Falls back to code points when it is missing.
 * CRLF is a single cluster, so Windows and Unix line endings count the same.
 */
export function countGraphemes(text: string, segmenter?: GraphemeSegmenter | null): number {
  if (!text) return 0
  const active = segmenter === undefined ? defaultSegmenter() : segmenter
  if (!active) return Array.from(text).length
  let total = 0
  const iterator = active.segment(text)[Symbol.iterator]()
  while (!iterator.next().done) total += 1
  return total
}

export function countMatches(text: string, pattern: RegExp): number {
  if (!text) return 0
  const matches = text.match(pattern)
  return matches ? matches.length : 0
}

/** Blank lines and line endings are normalized so `\n`, `\r\n` and `\r` agree. */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n')
}

export function countLines(text: string): number {
  if (!text) return 0
  const normalized = normalizeLineEndings(text)
  let breaks = 0
  for (let index = 0; index < normalized.length; index += 1) {
    if (normalized.charCodeAt(index) === 10) breaks += 1
  }
  return breaks + 1
}

/** Non-empty blocks separated by at least one blank line. */
export function countParagraphs(text: string): number {
  if (!text) return 0
  const normalized = normalizeLineEndings(text)
  let count = 0
  for (const block of normalized.split(PARAGRAPH_BREAK)) {
    if (block.trim()) count += 1
  }
  return count
}

/**
 * Sentence-ending marks, with runs collapsed and decimal points ignored, so
 * `你好。Hello!` is two sentences and `3.50` is not a sentence break.
 */
export function countSentences(text: string): number {
  if (!text) return 0
  const points = Array.from(text)
  let count = 0
  let hasContent = false
  let previous = ''
  for (let index = 0; index < points.length; index += 1) {
    const character = points[index]!
    if (SENTENCE_END.has(character)) {
      const next = points[index + 1]
      const isDecimalPoint = character === '.' && DIGIT.test(previous) && next !== undefined && DIGIT.test(next)
      if (!isDecimalPoint && hasContent) {
        count += 1
        hasContent = false
      }
      previous = character
      continue
    }
    if (!WHITESPACE_CHARACTER.test(character)) hasContent = true
    previous = character
  }
  return hasContent ? count + 1 : count
}

export function countCharactersWithoutSpaces(text: string, segmenter?: GraphemeSegmenter | null): number {
  if (!text) return 0
  const active = segmenter === undefined ? defaultSegmenter() : segmenter
  if (!active) {
    let count = 0
    for (const character of text) {
      if (!WHITESPACE_CLUSTER.test(character)) count += 1
    }
    return count
  }
  let count = 0
  for (const { segment } of active.segment(text)) {
    if (!WHITESPACE_CLUSTER.test(segment)) count += 1
  }
  return count
}

/**
 * The single entry point for text statistics. Pure and synchronous: the same
 * input always produces the same result, and nothing is read from or written to
 * the browser, the network or storage.
 */
export function analyzeText(text: string, options: TextStatsOptions = {}): TextStats {
  if (!text) return { ...EMPTY_TEXT_STATS }

  const chineseCharacters = countMatches(text, HAN_CHARACTER)
  const englishWords = countMatches(text, LATIN_WORD)
  const numericTokens = countMatches(text, NUMERIC_TOKEN)
  const segmenter = options.segmenter

  return {
    totalWords: chineseCharacters + englishWords + numericTokens,
    chineseCharacters,
    englishWords,
    numericTokens,
    characters: countGraphemes(text, segmenter),
    charactersWithoutSpaces: countCharactersWithoutSpaces(text, segmenter),
    sentences: countSentences(text),
    paragraphs: countParagraphs(text),
    lines: countLines(text),
    readingSeconds: englishWords / ENGLISH_WORDS_PER_MINUTE * 60 + chineseCharacters / CHINESE_CHARACTERS_PER_MINUTE * 60,
  }
}

export type { GraphemeSegmenter, TextStats, TextStatsOptions }
