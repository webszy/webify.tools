import assert from 'node:assert/strict'
import test from 'node:test'
import { supportedLocales } from '../config/locales'
import {
  FILE_TEXT_METRIC_KEYS,
  fileTextCountContent,
  fileTextCountCopy,
} from './file-text-count-content'
import { readingTimeLabel } from './word-counter-content'

const REQUIRED_TEXT_KEYS = [
  'drop', 'formats', 'reading', 'extracting', 'counting', 'workspaceTitle', 'fileInfoTitle',
  'sizeLabel', 'replace', 'reset', 'statsTitle', 'totalLabel', 'totalHint', 'charactersLabel',
  'readingTimeLabel', 'readingTimeUnderMinute', 'readingTimeMinutes', 'pagesLabel',
  'totalNote', 'readingTimeNote', 'privacyNote', 'howToTitle', 'howItWorksTitle',
  'faqTitle', 'relatedTitle',
] as const

test('every supported locale has complete copy for the page', () => {
  for (const { code: locale } of supportedLocales) {
    const content = fileTextCountContent[locale]
    assert.ok(content, locale)
    for (const key of REQUIRED_TEXT_KEYS) {
      assert.ok(content[key].trim().length > 0, `${locale} ${key}`)
    }
    for (const key of FILE_TEXT_METRIC_KEYS) {
      assert.ok(content.metrics[key].label.trim().length > 0, `${locale} metrics.${key}.label`)
      assert.ok(content.metrics[key].hint.trim().length > 0, `${locale} metrics.${key}.hint`)
    }
    assert.ok(content.howToSteps.length >= 3, `${locale} howToSteps`)
    assert.ok(content.howItWorksParagraphs.length >= 4, `${locale} howItWorksParagraphs`)
    assert.ok(content.faqItems.length >= 4, `${locale} faqItems`)
    for (const item of content.faqItems) {
      assert.ok(item.question.trim().length > 0, `${locale} faq question`)
      assert.ok(item.answer.trim().length > 0, `${locale} faq answer`)
    }
  }
})

test('the metric cards cover the statistics the page renders', () => {
  // Total Words, Characters, Reading Time, and Pages have their own panels, so
  // the detail cards cover the remaining shared statistics exactly once.
  assert.deepEqual([...FILE_TEXT_METRIC_KEYS], [
    'chineseCharacters',
    'englishWords',
    'charactersWithoutSpaces',
    'sentences',
    'paragraphs',
    'lines',
  ])
  assert.equal(new Set(FILE_TEXT_METRIC_KEYS).size, FILE_TEXT_METRIC_KEYS.length)
})

test('the english source and the simplified chinese copy stay distinct', () => {
  const english = fileTextCountContent.en
  const chinese = fileTextCountContent['zh-cn']
  assert.ok(chinese)
  assert.notEqual(chinese.totalLabel, english.totalLabel)
  assert.notEqual(chinese.howItWorksTitle, english.howItWorksTitle)
  assert.notEqual(chinese.totalNote, english.totalNote)
  assert.notEqual(chinese.privacyNote, english.privacyNote)
})

test('supported locales use authored copy and unknown locales fall back to english', () => {
  for (const { code } of supportedLocales) {
    const content = fileTextCountCopy(code)
    assert.ok(content, code)
    assert.equal(content, fileTextCountContent[code], code)
    if (code !== 'en') {
      for (const key of ['drop', 'reading', 'howToTitle', 'howItWorksTitle', 'faqTitle', 'relatedTitle'] as const) {
        assert.notEqual(content[key], fileTextCountContent.en[key], `${code} ${key}`)
      }
    }
  }
  assert.equal(fileTextCountCopy('fr'), fileTextCountContent.en)
  assert.equal(fileTextCountCopy(''), fileTextCountContent.en)
})

test('the page reuses the shared reading time formatter', () => {
  const english = fileTextCountCopy('en')
  const chinese = fileTextCountCopy('zh-cn')
  assert.equal(readingTimeLabel(english, 0), '0')
  assert.equal(readingTimeLabel(english, 12), '< 1 min')
  assert.equal(readingTimeLabel(english, 60), '1 min')
  assert.equal(readingTimeLabel(chinese, 5), '< 1 分钟')
  assert.equal(readingTimeLabel(chinese, 120), '2 分钟')
})

test('the copy promises local processing and no upload', () => {
  const english = fileTextCountContent.en
  assert.match(english.privacyNote, /never uploaded|never leaves/i)
  assert.match(english.formats, /PDF/)
  assert.match(english.formats, /DOCX/)
  assert.match(english.formats, /Markdown/)
  // The scanned-PDF behaviour is explained rather than hidden.
  const scanned = english.faqItems.find(item => /scanned/i.test(item.question))
  assert.ok(scanned, 'a FAQ entry about scanned PDFs')
  assert.match(scanned.answer, /0 words|zero words/i)
})
