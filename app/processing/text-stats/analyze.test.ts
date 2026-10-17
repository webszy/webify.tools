import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeText, countGraphemes, countLines, countParagraphs, countSentences } from './analyze'
import { EMPTY_TEXT_STATS, type GraphemeSegmenter } from './types'

const FAMILY_EMOJI = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}'
const CHINA_FLAG = '\u{1F1E8}\u{1F1F3}'

function stats(text: string) {
  return analyzeText(text)
}

test('empty text reports zero for every metric', () => {
  assert.deepEqual(stats(''), EMPTY_TEXT_STATS)
  assert.deepEqual(stats('   \n\t  ').totalWords, 0)
  assert.equal(stats('   \n\t  ').sentences, 0)
  assert.equal(stats('   \n\t  ').paragraphs, 0)
  assert.equal(stats('   \n\t  ').readingSeconds, 0)
})

test('counts English words and Chinese characters without double counting', () => {
  const english = stats('Hello world')
  assert.equal(english.englishWords, 2)
  assert.equal(english.chineseCharacters, 0)
  assert.equal(english.totalWords, 2)

  const chinese = stats('你好世界')
  assert.equal(chinese.chineseCharacters, 4)
  assert.equal(chinese.englishWords, 0)
  assert.equal(chinese.totalWords, 4)

  const mixed = stats('Hello 世界')
  assert.equal(mixed.englishWords, 1)
  assert.equal(mixed.chineseCharacters, 2)
  assert.equal(mixed.totalWords, 3)
})

test('counts simplified and traditional Han and ignores Chinese punctuation', () => {
  const traditional = stats('學習中文')
  assert.equal(traditional.chineseCharacters, 4)
  const punctuated = stats('你好，世界。')
  assert.equal(punctuated.chineseCharacters, 4)
  assert.equal(punctuated.totalWords, 4)
})

test('keeps contractions and hyphenated words as one English word', () => {
  assert.equal(stats("don't").englishWords, 1)
  assert.equal(stats('don\u2019t').englishWords, 1)
  assert.equal(stats('state-of-the-art').englishWords, 1)
  assert.equal(stats('state - of - the - art').englishWords, 4)
  assert.equal(stats('well\u2014known').englishWords, 2)
})

test('counts numbers as numeric tokens, not as English words', () => {
  const decimal = stats('3.50')
  assert.equal(decimal.numericTokens, 1)
  assert.equal(decimal.englishWords, 0)
  assert.equal(decimal.totalWords, 1)

  const year = stats('2026')
  assert.equal(year.numericTokens, 1)
  assert.equal(year.totalWords, 1)

  const grouped = stats('1,234 words')
  assert.equal(grouped.numericTokens, 1)
  assert.equal(grouped.englishWords, 1)
  assert.equal(grouped.totalWords, 2)
})

test('counts sentences and collapses consecutive end punctuation', () => {
  assert.equal(countSentences('你好。Hello!'), 2)
  assert.equal(countSentences('Hello world'), 1)
  assert.equal(countSentences('Hello!!! Really?'), 2)
  assert.equal(countSentences('Hello...'), 1)
  assert.equal(countSentences('3.50'), 1)
  assert.equal(countSentences('...'), 0)
  assert.equal(countSentences(''), 0)
  assert.equal(countSentences('第一句。第二句！第三句？'), 3)
})

test('counts paragraphs by blank lines and lines by real line breaks', () => {
  assert.equal(countParagraphs('hello\n\nworld'), 2)
  assert.equal(countParagraphs('hello\nworld'), 1)
  assert.equal(countParagraphs('hello\n   \nworld'), 2)
  assert.equal(countParagraphs('hello\n\n\nworld'), 2)
  assert.equal(countParagraphs('hello\n\nworld\n\ntrailing'), 3)
  assert.equal(countParagraphs(''), 0)

  assert.equal(countLines('a\nb'), 2)
  assert.equal(countLines('a\n\nb'), 3)
  assert.equal(countLines('a'), 1)
  assert.equal(countLines(''), 0)
})

test('treats Windows, macOS and Unix line endings identically', () => {
  const unix = 'hello\nworld'
  const windows = 'hello\r\nworld'
  const classicMac = 'hello\rworld'
  for (const sample of [windows, classicMac]) {
    assert.deepEqual(stats(sample), stats(unix))
  }
})

test('counts visible characters as grapheme clusters', () => {
  assert.equal(countGraphemes(FAMILY_EMOJI), 1)
  assert.equal(countGraphemes(CHINA_FLAG), 1)
  assert.equal(countGraphemes('e\u0301'), 1)
  assert.equal(stats(FAMILY_EMOJI).characters, 1)
  assert.equal(stats(`a ${FAMILY_EMOJI}`).characters, 3)
})

test('characters include whitespace and characters without spaces exclude it', () => {
  const sample = stats('a b\tc\n')
  assert.equal(sample.characters, 6)
  assert.equal(sample.charactersWithoutSpaces, 3)
  assert.equal(stats('   ').characters, 3)
  assert.equal(stats('   ').charactersWithoutSpaces, 0)
  assert.equal(stats('\u3000\u00a0').charactersWithoutSpaces, 0)
  assert.equal(stats('a\u3000b').charactersWithoutSpaces, 2)
})

test('estimates reading time from English words and Chinese characters', () => {
  assert.equal(stats('Hello world').readingSeconds, 0.6)
  assert.equal(stats('你好世界').readingSeconds, 0.8)
  assert.equal(stats('Hello 世界').readingSeconds, 0.7)
  const longEnglish = stats(Array.from({ length: 200 }, () => 'word').join(' '))
  assert.equal(Math.round(longEnglish.readingSeconds), 60)
  const longChinese = stats('字'.repeat(300))
  assert.equal(Math.round(longChinese.readingSeconds), 60)
})

test('handles many consecutive spaces and blank lines', () => {
  const sample = stats('one     two\n\n\n   \nthree')
  assert.equal(sample.englishWords, 3)
  assert.equal(sample.paragraphs, 2)
  assert.equal(sample.charactersWithoutSpaces, 11)
})

test('stays responsive on long input and matches a single-line baseline', () => {
  const paragraph = 'The quick brown fox jumps over the lazy dog. '
  const text = paragraph.repeat(400)
  const started = performance.now()
  const result = stats(text)
  const elapsed = performance.now() - started
  assert.equal(result.englishWords, 9 * 400)
  assert.equal(result.sentences, 400)
  assert.equal(result.paragraphs, 1)
  assert.ok(elapsed < 2000, `analysis took ${elapsed}ms`)
})

test('accepts an injected segmenter and works without Intl.Segmenter', () => {
  const calls: string[] = []
  const segmenter: GraphemeSegmenter = {
    segment(input: string) {
      calls.push(input)
      return [...input].map(segment => ({ segment }))
    },
  }
  const result = analyzeText('ab', { segmenter })
  assert.equal(result.characters, 2)
  assert.equal(calls.length, 2)

  const fallback = analyzeText(FAMILY_EMOJI, { segmenter: null })
  assert.equal(fallback.characters, 7)
})

test('combining marks stay inside Latin words in either normalization form', () => {
  for (const text of ['naïve', 'café-au-lait', 'ắ', 'a\u0308\u0301bc']) {
    const composed = analyzeText(text.normalize('NFC'))
    const decomposed = analyzeText(text.normalize('NFD'))
    assert.equal(composed.englishWords, 1)
    assert.equal(decomposed.englishWords, 1)
    assert.equal(decomposed.totalWords, composed.totalWords)
    assert.equal(decomposed.readingSeconds, composed.readingSeconds)
  }
})
