import assert from 'node:assert/strict'
import test from 'node:test'
import { legalPolicyDate, formatLegalDate } from '../config/legal'
import { en } from '../i18n/en'
import type { Messages } from '../i18n/en'
import { legalBlocks, parseLegalText } from './legal-text'

const sectionIds = {
  privacy: ['overview', 'files', 'metadata', 'collect', 'use', 'storage', 'analytics', 'advertising', 'authentication', 'infrastructure', 'retention', 'choices', 'security', 'children', 'international', 'changes', 'contact'],
  terms: ['acceptance', 'about', 'local', 'files', 'acceptable', 'output', 'thirdParties', 'intellectualProperty', 'availability', 'disclaimer', 'liability', 'suspension', 'governing', 'changes', 'contact'],
} as const

test('legal date is a fixed calendar day', () => {
  assert.equal(legalPolicyDate, '2026-10-12')
  for (const lang of ['en', 'zh-CN', 'zh-TW', 'ja', 'es']) {
    assert.match(formatLegalDate(lang), /2026/)
  }
  assert.match(formatLegalDate('en'), /October/)
  assert.match(formatLegalDate('en'), /\b12\b/)
  assert.match(formatLegalDate('es'), /octubre/i)
})

test('legal text keeps only safe links', () => {
  assert.deepEqual(parseLegalText('See the [Terms of Use](terms) and [Privacy Policy](privacy).'), [
    { type: 'text', text: 'See the ' },
    { type: 'internal', text: 'Terms of Use', href: '/terms' },
    { type: 'text', text: ' and ' },
    { type: 'internal', text: 'Privacy Policy', href: '/privacy' },
    { type: 'text', text: '.' },
  ])
  assert.deepEqual(parseLegalText('[Cloudflare](https://www.cloudflare.com/privacypolicy/)'), [
    { type: 'external', text: 'Cloudflare', href: 'https://www.cloudflare.com/privacypolicy/' },
  ])
  const unsafe = parseLegalText('[bad](javascript:alert(1)) [also](http://example.com)')
  assert.equal(unsafe.map(segment => segment.text).join(''), '[bad](javascript:alert(1)) [also](http://example.com)')
  assert.ok(unsafe.every(segment => segment.type === 'text'))
  assert.deepEqual(legalBlocks('One.\n\n- First\n- Second\n\nTail.'), [
    { type: 'p', text: 'One.' },
    { type: 'list', items: ['First', 'Second'] },
    { type: 'p', text: 'Tail.' },
  ])
})

test('published legal copy stays within the english word budget and links safely', async () => {
  const catalogs: Messages[] = [
    en,
    (await import('../i18n/zh-cn')).messages,
    (await import('../i18n/zh-tw')).messages,
    (await import('../i18n/ja')).messages,
    (await import('../i18n/es')).messages,
  ]
  for (const kind of ['privacy', 'terms'] as const) {
    const english = Object.entries(en.legal[kind])
      .filter(([key]) => key.endsWith('Body'))
      .map(([, value]) => value)
      .join(' ')
    const count = english.split(/\s+/).filter(Boolean).length
    assert.ok(count > 400 && count <= 2500, `${kind} english body is ${count} words`)
  }
  for (const messages of catalogs) {
    for (const kind of ['privacy', 'terms'] as const) {
      const section = messages.legal[kind] as unknown as Record<string, string>
      for (const id of sectionIds[kind]) {
        const body = section[`${id}Body`]
        const title = section[`${id}Title`]
        assert.ok(typeof body === 'string' && body.trim().length > 0, `${kind} ${id} body`)
        assert.ok(typeof title === 'string' && title.trim().length > 0, `${kind} ${id} title`)
        for (const block of legalBlocks(body)) {
          const texts = block.type === 'list' ? block.items : [block.text]
          for (const text of texts) {
            for (const segment of parseLegalText(text)) {
              if (segment.type === 'external') assert.match(segment.href, /^https:\/\//)
              if (segment.type === 'internal') assert.match(segment.href, /^\/(privacy|terms)$/)
            }
          }
        }
      }
    }
    if (messages !== en) {
      assert.notEqual(messages.legal.privacyTitle, en.legal.privacyTitle)
      assert.notEqual(messages.legal.termsTitle, en.legal.termsTitle)
      assert.notEqual(messages.legal.privacyDescription, en.legal.privacyDescription)
      assert.notEqual(messages.legal.termsDescription, en.legal.termsDescription)
    }
  }
})
