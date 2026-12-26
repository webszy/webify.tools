import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { en } from '../app/i18n/en.ts'
import { formatBinaryBytes } from '../app/processing/image-compression/image.ts'
import { MARKDOWN_MAX_BYTES, markdownExceedsLimit } from '../app/processing/markdown-to-html/input.ts'
import { FILE_TEXT_MAX_BYTES } from '../app/processing/file-text/extract.ts'
import { MOBILE_VIDEO_BYTE_LIMIT, DESKTOP_VIDEO_BYTE_LIMIT } from '../app/processing/video-mute/limits.ts'
import { buildInfo } from './build-info.mjs'
import { checkSiteFaq } from './lib/site-faq.mjs'
import { visibleText } from './lib/tool-editorial.mjs'

test('build metadata discloses only version fields and separates unknown from clean', () => {
  const id = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
  const env = { GITHUB_SHA: 'a'.repeat(40), BUILD_ENVIRONMENT: 'ci', SECRET: 'private' }
  const info = buildInfo(id, env, command => command === 'status' ? '' : 'b'.repeat(40))
  assert.deepEqual(info, {
    schemaVersion: 1, commitSha: 'b'.repeat(40), environment: 'ci', dirty: false,
    buildVersion: id, builtAt: new Date(info.builtAt).toISOString(),
  })
  assert.equal(buildInfo(id, env, () => 'modified').dirty, true)
  assert.equal(buildInfo(id, env, () => undefined).commitSha, env.GITHUB_SHA)
  const missing = buildInfo('private', { GITHUB_SHA: 'private', BUILD_ENVIRONMENT: 'private' }, () => undefined)
  for (const field of ['commitSha', 'environment', 'dirty', 'buildVersion']) assert.equal(missing[field], 'Unknown')
})

test('scripts and hidden nodes cannot replace visible copy or an accordion answer', () => {
  const groups = Object.values(en.faq).filter(section => section?.title)
  const main = JSDOM.fragment(groups.map(({ title, ...items }) => `<section class="faq-section"><h2>${title}</h2>
    ${Object.entries(items).map(([key, item]) => `<h3><button aria-expanded="false" aria-controls="${key}">${item.question}</button></h3>
      <div id="${key}" hidden>${item.answer.split('\n\n').map(text => `<p>${text}</p>`).join('')}</div>`).join('')}
    </section>`).join(''))
  checkSiteFaq(main, en)
  const paragraph = main.querySelector('p')
  const text = paragraph.textContent
  paragraph.innerHTML = `<script>${text}</script><span hidden>${text}</span>`
  assert.equal(visibleText(paragraph), '')
  assert.throws(() => checkSiteFaq(main, en), /answer is in SSR/)
})

test('registered binary limits keep their byte boundaries and localized MiB labels', async () => {
  assert.equal(markdownExceedsLimit('x'.repeat(MARKDOWN_MAX_BYTES)), false)
  assert.equal(markdownExceedsLimit('x'.repeat(MARKDOWN_MAX_BYTES + 1)), true)
  assert.deepEqual([MARKDOWN_MAX_BYTES, FILE_TEXT_MAX_BYTES, MOBILE_VIDEO_BYTE_LIMIT, DESKTOP_VIDEO_BYTE_LIMIT].map(formatBinaryBytes),
    ['5 MiB', '50 MiB', '50 MiB', '100 MiB'])
  for (const code of ['en', 'zh-cn', 'zh-tw', 'ja', 'es']) {
    const { tools } = code === 'en' ? en : (await import('../app/i18n/' + code + '.ts')).messages
    assert.match(tools['markdown-to-html'].facts.limitations, /5 MiB/)
    assert.match(tools['file-text-count'].facts.input, /50 MiB/)
    for (const id of ['video-mute', 'increase-video-volume', 'decrease-video-volume']) {
      assert.match(tools[id].facts.input, /50 MiB.*100 MiB/)
    }
  }
})
