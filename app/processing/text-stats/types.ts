/**
 * Text statistics contract shared by text-based tools (Text Word Counter today,
 * a future File Word Counter can reuse the same engine and result shape).
 * Pure data only: no Vue, no registry, no browser state.
 */
export interface TextStats {
  /** Chinese characters + English words + numeric tokens. Never a double count. */
  totalWords: number
  /** One Han character counts as one, in simplified or traditional form. */
  chineseCharacters: number
  /** Latin-script words. Numbers are counted separately and are not included here. */
  englishWords: number
  /** Standalone numbers and decimals such as `2026` or `3.50`. */
  numericTokens: number
  /** User-visible characters, counted as Unicode grapheme clusters. Includes whitespace. */
  characters: number
  /** The same grapheme count with every Unicode whitespace cluster removed. */
  charactersWithoutSpaces: number
  /** Sentence-ending punctuation runs. Consecutive marks count once. */
  sentences: number
  /** Non-empty text blocks separated by a blank line. */
  paragraphs: number
  /** Physical lines. Empty lines are included; empty input is zero. */
  lines: number
  /** Estimated reading time in seconds: English words at 200 wpm, Han characters at 300 cpm. */
  readingSeconds: number
}

/** Minimum contract needed to count grapheme clusters, so callers and tests can inject one. */
export interface GraphemeSegmenter {
  segment(input: string): Iterable<{ segment: string }>
}

export interface TextStatsOptions {
  /** Defaults to a shared `Intl.Segmenter`, or a code-point fallback when it is unavailable. */
  segmenter?: GraphemeSegmenter | null
}

export const EMPTY_TEXT_STATS: TextStats = Object.freeze({
  totalWords: 0,
  chineseCharacters: 0,
  englishWords: 0,
  numericTokens: 0,
  characters: 0,
  charactersWithoutSpaces: 0,
  sentences: 0,
  paragraphs: 0,
  lines: 0,
  readingSeconds: 0,
})

/** Documented reading-speed assumptions, also shown in the page copy. */
export const ENGLISH_WORDS_PER_MINUTE = 200
export const CHINESE_CHARACTERS_PER_MINUTE = 300

export const TEXT_STATS_METRIC_KEYS = [
  'totalWords',
  'chineseCharacters',
  'englishWords',
  'characters',
  'charactersWithoutSpaces',
  'sentences',
  'paragraphs',
  'lines',
] as const

export type TextStatsMetricKey = typeof TEXT_STATS_METRIC_KEYS[number]

// Editor scheduling thresholds, in UTF-16 code units.
export const THROTTLE_THRESHOLD = 20_000
export const LARGE_THROTTLE_THRESHOLD = 200_000
