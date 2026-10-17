import assert from 'node:assert/strict'
import test from 'node:test'
import { supportedLocales } from '../config/locales'
import {
  WORD_COUNTER_METRIC_KEYS,
  readingTimeLabel,
  wordCounterContent,
  wordCounterCopy,
} from './word-counter-content'

test('every supported locale has complete copy for the page', () => {
  for (const { code: locale } of supportedLocales) {
    const content = wordCounterContent[locale]
    assert.ok(content, locale)
    for (const key of ['editorLabel', 'placeholder', 'paste', 'copy', 'copied', 'clear', 'pasteFailed', 'copyFailed', 'statsTitle', 'totalLabel', 'totalHint', 'charactersLabel', 'readingTimeLabel', 'readingTimeUnderMinute', 'readingTimeMinutes', 'totalNote', 'readingTimeNote', 'howToTitle', 'howItWorksTitle', 'faqTitle', 'relatedTitle'] as const) {
      assert.ok(content[key].trim().length > 0, `${locale} ${key}`)
    }
    for (const key of WORD_COUNTER_METRIC_KEYS) {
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

test('the english source and the simplified chinese copy stay distinct', () => {
  const english = wordCounterContent.en
  const chinese = wordCounterContent['zh-cn']
  assert.ok(chinese)
  assert.notEqual(chinese.totalLabel, english.totalLabel)
  assert.notEqual(chinese.howItWorksTitle, english.howItWorksTitle)
  assert.notEqual(chinese.totalNote, english.totalNote)
})

test('supported locales use authored copy and unknown locales fall back to english', () => {
  for (const { code } of supportedLocales) {
    const content = wordCounterCopy(code)
    assert.ok(content, code)
    assert.equal(content, wordCounterContent[code], code)
    if (code !== 'en') {
      for (const key of ['editorLabel', 'howToTitle', 'howItWorksTitle', 'faqTitle', 'relatedTitle'] as const) {
        assert.notEqual(content[key], wordCounterContent.en[key], `${code} ${key}`)
      }
    }
  }
  assert.equal(wordCounterCopy('fr'), wordCounterContent.en)
  assert.equal(wordCounterCopy(''), wordCounterContent.en)
})

test('reading time labels cover empty, under a minute, and rounded minutes', () => {
  const english = wordCounterCopy('en')
  assert.equal(readingTimeLabel(english, 0), '0')
  assert.equal(readingTimeLabel(english, 12), '< 1 min')
  assert.equal(readingTimeLabel(english, 59.9), '< 1 min')
  assert.equal(readingTimeLabel(english, 60), '1 min')
  assert.equal(readingTimeLabel(english, 300), '5 min')
  assert.equal(readingTimeLabel(wordCounterCopy('zh-cn'), 0), '0')
  assert.equal(readingTimeLabel(wordCounterCopy('zh-cn'), 5), '< 1 分钟')
  assert.equal(readingTimeLabel(wordCounterCopy('zh-cn'), 120), '2 分钟')
})
