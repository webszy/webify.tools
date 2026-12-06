import assert from 'node:assert/strict'
import { documentViewerCopy } from '../../app/data/document-viewer-content.ts'
import { fileTextCountCopy } from '../../app/data/file-text-count-content.ts'
import { wordCounterCopy } from '../../app/data/word-counter-content.ts'
import { tools } from '../../app/data/tools.ts'
import { toolGuideCopy, toolGuideLabels, toolGuideLinks } from '../../app/i18n/tool-guides/index.ts'

const independentCopy = {
  'document-viewer': documentViewerCopy,
  'file-text-count': fileTextCountCopy,
  'word-counter': wordCounterCopy,
}

const detailedInstructions = {
  ...Object.fromEntries([
    'smart-print', 'save-your-paper', 'chinese-homework-printer',
    'sensitive-text-redactor', 'sensitive-file-redactor', 'document-metadata-remover',
    'face-blur', 'favicon-generator', 'make-picture-black-and-white', 'qr-generator', 'svg-animation-presets',
    'document-field-extractor', 'markdown-to-html', 'local-llm-hardware-calculator',
  ].map(id => [id, messages => Object.values(messages.tools[id].content.steps)])),
  ...Object.fromEntries(['video-trimmer', 'increase-video-volume', 'decrease-video-volume']
    .map(id => [id, messages => [messages.tools[id].content.howBody]])),
  'android-tv-debloat': messages => Object.values(messages.tools['android-tv-debloat'].content.sections).map(section => section.body),
  'sprite-normal-map-generator': messages => messages.pages.spriteNormals.steps,
}

export function toolFaq(id, messages, locale) {
  const page = independentCopy[id]?.(locale)
  if (page) return page.faqItems
  if (id === 'sprite-normal-map-generator') return messages.pages.spriteNormals.faq
  const { content } = messages.tools[id]
  if (content?.faqOneQuestion) {
    return [
      { question: content.faqOneQuestion, answer: content.faqOneAnswer },
      { question: content.faqTwoQuestion, answer: content.faqTwoAnswer },
    ]
  }
  return Object.values(content?.faq ?? {})
}

export function normalizedText(value) {
  return value.replace(/\s+/g, ' ').trim()
}

export function visibleText(element) {
  if (!element || element.closest('[hidden], [aria-hidden="true"], noscript')) return ''
  const copy = element.cloneNode(true)
  copy.querySelectorAll('[hidden], [aria-hidden="true"], svg, script, style, template, noscript').forEach(child => child.remove())
  return normalizedText(copy.textContent)
}

function independentArticle(id) {
  return id === 'compress-image' || id === 'compress-image-to-target-size'
}

function assertCopy(surface, values, label) {
  const rendered = visibleText(surface)
  for (const value of values) {
    assert.ok(typeof value === 'string' && value.trim(), `${label} has localized copy`)
    assert.ok(rendered.includes(normalizedText(value)), `${label} missing in SSR: ${value}`)
  }
}

export function checkToolInstructions(main, tool, messages, locale) {
  const { facts, content } = messages.tools[tool.id]
  if (independentArticle(tool.id)) {
    const article = main.querySelector(`[data-tool-editorial="${tool.id}"]`)
    assert.ok(article, `${tool.id} guide is rendered independently`)
    assert.equal(main.querySelectorAll('.tool-facts').length, 0, `${tool.id} has one explanation of its features`)
    assertCopy(article, Object.values(content.steps), 'Compression instructions')
    return
  }
  const instructions = main.querySelector('[data-tool-fact="how"]')
  const detailed = independentCopy[tool.id]?.(locale).howToSteps ?? detailedInstructions[tool.id]?.(messages)
  if (detailed) {
    assert.equal(instructions, null, 'The concise instruction is superseded by the full guide')
    assert.ok(detailed.length, 'Detailed instructions must contain steps')
    assertCopy(main, detailed, 'Detailed tool instructions in SSR')
  }
  else {
    assert.equal(visibleText(instructions), normalizedText(facts.how), 'Localized tool instructions in SSR')
  }
}

export function checkToolEditorial(main, tool, messages, locale) {
  const { facts, content } = messages.tools[tool.id]
  if (independentArticle(tool.id)) {
    const article = main.querySelector(`[data-tool-editorial="${tool.id}"]`)
    const values = [
      ...Object.values(content.formats).flatMap(row => [row.behavior, row.use]),
      ...Object.values(content.faq).flatMap(item => [item.question, item.answer]),
    ]
    if (tool.id === 'compress-image-to-target-size') {
      values.push(content.presetsBody, content.worksBody, content.qualityBody, content.limitsBody)
    }
    else values.push(content.introBody)
    assertCopy(article, values, 'Compression formats, output behavior, privacy and limits')
    const links = [...article.querySelectorAll('.compress-related li')]
    const recommendations = Object.entries(content.related)
    assert.equal(links.length, recommendations.length, 'All compression recommendations rendered')
    for (const [index, [id, reason]] of recommendations.entries()) {
      const related = tools.find(candidate => candidate.id === id && candidate.indexable && candidate.status === 'ready')
      assert.ok(related, `Compression recommendation is indexable: ${id}`)
      const item = links[index]
      assert.equal(item.querySelector('a')?.getAttribute('href'), `/${locale}${related.url}`, 'Localized compression recommendation')
      assertCopy(item, [messages.tools[id].name, reason], 'Compression recommendation explanation')
    }
  }
  else {
    const summary = main.querySelector(`[data-tool-facts="${tool.id}"]`)
    assert.ok(summary, 'Core facts are rendered before choosing a file')
    for (const key of ['input', 'output', 'limitations']) {
      assert.equal(visibleText(summary.querySelector(`[data-tool-fact="${key}"]`)), normalizedText(facts[key]), `Localized ${key} fact in HTML`)
    }
    if (tool.localOnly) {
      const privacy = facts.privacy ?? messages.toolFacts.localProcessing
      assert.equal(visibleText(summary.querySelector('[data-tool-fact="privacy"]')), normalizedText(privacy), 'Localized privacy fact in HTML')
    }
  }
  checkToolInstructions(main, tool, messages, locale)
  const existingFaq = toolFaq(tool.id, messages, locale)
  assertCopy(main, existingFaq.flatMap(item => [item.question, item.answer]), 'Tool FAQ in SSR')
  if (tool.id === 'document-viewer') {
    const page = documentViewerCopy(locale)
    assertCopy(main, [...page.securityPoints, ...page.howItWorksParagraphs], 'Document preview behavior in SSR')
  }

  const guide = toolGuideCopy(locale, tool.id)
  if (!guide) return { sections: 0, questions: existingFaq.length, recommendations: independentArticle(tool.id) ? Object.keys(content.related).length : 0 }
  const surface = main.querySelector(`[data-tool-guide="${tool.id}"]`)
  assert.ok(surface, 'Tool guidance is rendered in SSR before input')
  const sections = guide.sections ?? []
  for (const [index, section] of sections.entries()) {
    assertCopy(surface.children[index], [section.title, ...(section.body ? [section.body] : []), ...(section.points ?? [])], 'Guide section')
  }
  const details = [...surface.querySelectorAll('details')]
  const questions = guide.faq ?? []
  assert.equal(details.length, questions.length, 'Rendered guide question count')
  if (questions.length) assertCopy(surface.querySelector('[data-guide-faq] h2'), [toolGuideLabels[locale].faq], 'Localized FAQ heading')
  for (const [index, item] of questions.entries()) {
    assertCopy(details[index].querySelector('summary'), [item.question], 'FAQ question')
    assertCopy(details[index].querySelector('p'), [item.answer], 'FAQ answer')
  }
  const recommendations = toolGuideLinks(guide)
  assert.equal(recommendations.length, Object.keys(guide.related ?? {}).length, 'All recommendations are indexable tools')
  const items = [...surface.querySelectorAll('[data-guide-related] li')]
  assert.equal(items.length, recommendations.length, 'Rendered recommendation count')
  if (recommendations.length) {
    const heading = independentCopy[tool.id]?.(locale).relatedTitle
      ?? (typeof content?.related === 'string' ? content.related : undefined)
      ?? (tool.id === 'sprite-normal-map-generator' ? messages.pages.spriteNormals.related : undefined)
      ?? (tool.id === 'video-trimmer' ? messages.pages.trimmer.related : undefined)
      ?? (tool.id.endsWith('video-volume') ? messages.pages.loudness.related : undefined)
      ?? (tool.id.startsWith('sensitive-') ? messages.pages.redaction.related : undefined)
      ?? toolGuideLabels[locale].related
    assertCopy(surface.querySelector('[data-guide-related] h2'), [heading], 'Localized recommendations heading')
  }
  for (const [index, item] of recommendations.entries()) {
    assert.notEqual(item.id, tool.id, 'Tools do not recommend themselves')
    assert.equal(items[index].querySelector('a')?.getAttribute('href'), `/${locale}${item.url}`, 'Localized recommendation URL')
    assertCopy(items[index], [messages.tools[item.id].name, item.explanation], 'Recommendation explanation')
  }
  return { sections: sections.length, questions: existingFaq.length + questions.length, recommendations: recommendations.length }
}
