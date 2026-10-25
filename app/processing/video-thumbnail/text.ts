import { ProcessingError } from '../errors'
import { ThumbnailError } from './errors'
import type { ThumbnailTextPosition, ThumbnailTextSize } from './types'

/** Matches the input's `maxlength`; longer text is rejected, never truncated. */
export const TITLE_MAX_LENGTH = 80
export const TITLE_MAX_LINES = 3
/** Same stack the contact sheet uses: system fonts only, no remote font request. */
export const THUMBNAIL_FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

/** Font size as a fraction of the output width, so scale never changes the look. */
const SIZE_RATIO: Record<ThumbnailTextSize, number> = { small: 0.05, medium: 0.065, large: 0.085 }
const MIN_FONT_SIZE = 12
const MAX_FONT_SIZE = 240
/** How far the text may shrink before the title counts as too long. */
const MIN_FONT_SCALE = 0.5
const LINE_HEIGHT_RATIO = 1.2
const SIDE_MARGIN_RATIO = 0.06
const MIN_SIDE_MARGIN = 12
const VERTICAL_MARGIN_RATIO = 0.05
const MIN_VERTICAL_MARGIN = 12

/** CJK, Hangul and fullwidth punctuation: breakable between characters. */
const BREAKABLE = /[\u1100-\u11FF\u2E80-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uA960-\uA97F\uAC00-\uD7FF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/
/** Characters that must not open a line (basic 禁则处理). */
const NO_LINE_START = /^[。、，．！？；：）］｝」』】〉》…·,.!?;:)\]}%]$/u
const WHITESPACE = /\s/u

export type TextMeasurer = (text: string, font: string) => number

export interface ThumbnailTextLayout {
  lines: string[]
  fontSize: number
  lineHeight: number
  blockHeight: number
  /** Top edge of the text block, in output pixels. */
  top: number
  font: string
}

interface SegmenterLike {
  segment: (input: string) => Iterable<{ segment: string }>
}

const SegmenterConstructor = (Intl as unknown as {
  Segmenter?: new (locales?: string, options?: { granularity: 'grapheme' }) => SegmenterLike
}).Segmenter

const graphemeSegmenter = SegmenterConstructor
  ? new SegmenterConstructor(undefined, { granularity: 'grapheme' })
  : null

/**
 * Grapheme clusters, so an emoji or a combining mark is never split in half.
 * `Intl.Segmenter` is used when available and code points otherwise.
 */
export function segmentGraphemes(text: string): string[] {
  if (graphemeSegmenter) return Array.from(graphemeSegmenter.segment(text), part => part.segment)
  return Array.from(text)
}

export function thumbnailFont(fontSize: number): string {
  return `700 ${Math.round(fontSize)}px ${THUMBNAIL_FONT_STACK}`
}

/** Text may use the cover minus a margin on each side. */
export function titleMaxWidth(width: number): number {
  return Math.max(1, width - 2 * Math.max(MIN_SIDE_MARGIN, Math.round(width * SIDE_MARGIN_RATIO)))
}

function baseFontSize(width: number, height: number, size: ThumbnailTextSize): number {
  const fromWidth = Math.round(width * SIZE_RATIO[size])
  // A wide, short cover must not be filled by three lines of text.
  const fromHeight = Math.floor((height * 0.8) / (TITLE_MAX_LINES * LINE_HEIGHT_RATIO))
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, fromWidth, Math.max(MIN_FONT_SIZE, fromHeight)))
}

/** Break a word that is wider than the line into as few pieces as possible. */
function pushWord(out: string[], word: string, maxWidth: number, font: string, measure: TextMeasurer): void {
  if (measure(word, font) <= maxWidth) {
    out.push(word)
    return
  }
  let chunk = ''
  for (const grapheme of segmentGraphemes(word)) {
    if (chunk && measure(chunk + grapheme, font) > maxWidth) {
      out.push(chunk)
      chunk = grapheme
    }
    else chunk += grapheme
  }
  if (chunk) out.push(chunk)
}

/**
 * Split text into wrap atoms: Latin words stay whole, CJK characters and emoji
 * stand alone, spaces become their own atom so lines can be trimmed.
 */
export function titleAtoms(text: string, maxWidth: number, font: string, measure: TextMeasurer): string[] {
  const atoms: string[] = []
  let word = ''
  const flush = () => {
    if (!word) return
    pushWord(atoms, word, maxWidth, font, measure)
    word = ''
  }
  for (const grapheme of segmentGraphemes(text)) {
    if (WHITESPACE.test(grapheme)) {
      flush()
      atoms.push(' ')
      continue
    }
    if (BREAKABLE.test(grapheme)) {
      flush()
      atoms.push(grapheme)
      continue
    }
    word += grapheme
  }
  flush()
  return atoms
}

/** Greedy line filling, one line at a time, never dropping a character. */
export function wrapTitle(text: string, maxWidth: number, font: string, measure: TextMeasurer): string[] {
  const lines: string[] = []
  let line = ''
  for (const atom of titleAtoms(text, maxWidth, font, measure)) {
    if (atom === ' ') {
      if (line) line += ' '
      continue
    }
    if (line.trim().length > 0 && measure(line + atom, font) > maxWidth) {
      lines.push(line.trimEnd())
      line = ''
      // A closing mark stays with the line it closes instead of opening a new one.
      if (NO_LINE_START.test(atom) && lines.length > 0) {
        lines[lines.length - 1] += atom
        continue
      }
    }
    line += atom
  }
  if (line.trim().length > 0) lines.push(line.trimEnd())
  return lines
}

interface FittedTitle {
  lines: string[]
  fontSize: number
  font: string
}

function fits(text: string, width: number, fontSize: number, measure: TextMeasurer): string[] | null {
  const font = thumbnailFont(fontSize)
  const lines = wrapTitle(text, titleMaxWidth(width), font, measure)
  return lines.length <= TITLE_MAX_LINES && lines.every(line => measure(line, font) <= titleMaxWidth(width)) ? lines : null
}

/** Largest font size that keeps the whole title inside three lines. */
function fitTitle(text: string, width: number, height: number, size: ThumbnailTextSize, measure: TextMeasurer): FittedTitle {
  const base = baseFontSize(width, height, size)
  const minimum = Math.max(MIN_FONT_SIZE, Math.round(base * MIN_FONT_SCALE))
  const step = Math.max(1, Math.round(base * 0.02))
  for (let fontSize = base; fontSize >= minimum; fontSize -= step) {
    const lines = fits(text, width, fontSize, measure)
    if (lines) return { lines, fontSize, font: thumbnailFont(fontSize) }
  }
  // The loop can stop above the floor; the floor itself is still worth a try.
  const lines = fits(text, width, minimum, measure)
  if (lines) return { lines, fontSize: minimum, font: thumbnailFont(minimum) }
  throw new ThumbnailError('title-too-long', 'This title is too long to fit on the thumbnail.')
}

/**
 * Lay out the title for a given output size. Pure apart from the injected
 * measurer, so it can be tested without a canvas.
 */
export function layoutThumbnailText(options: {
  text: string
  size: ThumbnailTextSize
  position: ThumbnailTextPosition
  width: number
  height: number
  measure: TextMeasurer
}): ThumbnailTextLayout {
  const { text, size, position, width, height, measure } = options
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new ProcessingError('invalid-input', 'The output size is invalid.')
  }
  // A single-line input still tolerates pasted newlines and tabs.
  const trimmed = text.replace(/\s+/gu, ' ').trim()
  if (!trimmed) throw new ProcessingError('invalid-input', 'Enter a title or turn the title off.')
  if (trimmed.length > TITLE_MAX_LENGTH) throw new ThumbnailError('title-too-long', 'Use at most 80 characters for the title.')

  const { lines, fontSize, font } = fitTitle(trimmed, width, height, size, measure)
  const lineHeight = fontSize * LINE_HEIGHT_RATIO
  const blockHeight = lines.length * lineHeight
  if (blockHeight > height) throw new ThumbnailError('title-too-long', 'This title is too tall for the thumbnail.')
  const margin = Math.max(MIN_VERTICAL_MARGIN, Math.round(height * VERTICAL_MARGIN_RATIO))
  const requested = position === 'top'
    ? margin
    : position === 'center' ? (height - blockHeight) / 2 : height - margin - blockHeight
  const top = Math.max(0, Math.min(Math.max(0, height - blockHeight), requested))
  return { lines, fontSize, lineHeight, blockHeight, top, font }
}
