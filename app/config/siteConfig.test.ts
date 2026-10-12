import assert from 'node:assert/strict'
import test from 'node:test'
import { publishedProjectUrl, publishedProjects, publishedXUrl, siteConfig, type SiteProject } from './siteConfig'

const sample: SiteProject[] = [
  {
    id: 'a',
    name: ' Project A ',
    url: 'https://example.com/a',
    description: { en: 'English A', 'zh-cn': '中文 A', es: '   ' },
  },
  {
    id: 'hidden',
    name: 'Hidden',
    url: 'https://example.com/hidden',
    description: { en: 'Hidden' },
    visible: false,
  },
  {
    id: 'bad',
    name: 'Bad',
    url: 'javascript:alert(1)',
    description: { en: 'Bad' },
  },
  {
    id: 'b',
    name: 'Project B',
    url: 'https://example.org/b',
    description: { en: 'English B', ja: '日本語 B' },
  },
]

test('the published maker profile stays on verified config', () => {
  assert.equal(siteConfig.maker.name, 'Walter')
  assert.equal(siteConfig.social.x, 'https://x.com/WalterAIBuilder')
  assert.equal(publishedXUrl(siteConfig.social.x), 'https://x.com/WalterAIBuilder')
  assert.equal(siteConfig.contact.email, 'cycceme@gmail.com')
  const visible = siteConfig.projects.filter(project => project.visible !== false)
  assert.deepEqual(publishedProjects(siteConfig.projects, 'en').map(project => project.id), visible.map(project => project.id))
})

test('published x urls stay on https x or twitter profiles', () => {
  assert.equal(publishedXUrl(''), null)
  assert.equal(publishedXUrl('https://x.com/example'), 'https://x.com/example')
  assert.equal(publishedXUrl('https://twitter.com/example'), 'https://twitter.com/example')
  assert.equal(publishedXUrl('http://x.com/example'), null)
  assert.equal(publishedXUrl('https://example.com/walter'), null)
  assert.equal(publishedXUrl('javascript:alert(1)'), null)
})

test('published projects follow config order, visibility, and locale fallback', () => {
  const english = publishedProjects(sample, 'en')
  assert.deepEqual(english.map(project => project.id), ['a', 'b'])
  assert.equal(english[0]?.name, 'Project A')
  assert.equal(english[0]?.url, 'https://example.com/a')
  assert.equal(english[0]?.description, 'English A')
  assert.equal(publishedProjects(sample, 'zh-cn')[0]?.description, '中文 A')
  assert.equal(publishedProjects(sample, 'ja')[1]?.description, '日本語 B')
  assert.equal(publishedProjects(sample, 'es')[0]?.description, 'English A')
  assert.equal(publishedProjects(sample, 'zh-tw')[0]?.description, 'English A')
  assert.equal(publishedProjects(sample, 'fr')[0]?.description, 'English A')
  assert.deepEqual(publishedProjects([], 'en'), [])
  assert.equal(publishedProjectUrl('http://example.com'), null)
  assert.equal(publishedProjectUrl('https://user:pass@example.com'), null)
})
