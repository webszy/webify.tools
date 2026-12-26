import assert from 'node:assert/strict'
import { en } from '../../app/i18n/en.ts'
import { lookup } from '../../app/i18n/translate.ts'
import { normalizedText as normalizeText, visibleText as ssrText } from './tool-editorial.mjs'

const faqSections = Object.entries(en.faq).filter(([, value]) => typeof value === 'object' && 'title' in value)

export function checkSiteFaq(main, messages) {
  const sections = [...main.querySelectorAll('.faq-section')]
  assert.equal(sections.length, faqSections.length, 'All FAQ sections are rendered by SSR')
  let questionsChecked = 0
  for (const [index, [sectionId, entries]] of faqSections.entries()) {
    const section = sections[index]
    assert.equal(ssrText(section.querySelector('h2')), normalizeText(lookup(messages, `faq.${sectionId}.title`)), 'Localized FAQ section heading')
    const headings = [...section.querySelectorAll('h3')]
    const items = Object.keys(entries).filter(key => key !== 'title')
    assert.equal(headings.length, items.length, `All ${sectionId} FAQ headings are rendered by SSR`)
    for (const [itemIndex, itemId] of items.entries()) {
      const key = `faq.${sectionId}.${itemId}`
      const heading = headings[itemIndex]
      const button = heading.querySelector('button')
      const question = normalizeText(lookup(messages, `${key}.question`))
      assert.ok(question, `${key} has a localized question`)
      assert.equal(ssrText(heading), question, `${key} question is in the SSR heading`)
      assert.equal(ssrText(button), question, `${key} question labels the accordion button`)
      const answerId = button.getAttribute('aria-controls')
      const answer = main.getRootNode().getElementById(answerId)
      assert.equal(button.getAttribute('aria-expanded'), 'false', `${key} starts collapsed`)
      assert.ok(answer?.hidden && section.contains(answer), `${key} has a collapsed answer panel in SSR`)
      const paragraphs = lookup(messages, `${key}.answer`).split('\n\n').map(normalizeText)
      assert.ok(paragraphs.every(Boolean), `${key} has a localized answer`)
      // Remove only the accordion's own collapsed state. Scripts and hidden descendants cannot satisfy this check.
      const expanded = answer.cloneNode(true)
      expanded.removeAttribute('hidden')
      assert.deepEqual([...expanded.querySelectorAll(':scope > p')].map(ssrText), paragraphs, `${key} answer is in SSR`)
      questionsChecked++
    }
  }
  return questionsChecked
}
