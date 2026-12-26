import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const source = stripTypeScriptTypes(readFileSync(new URL('../app/plugins/analytics.client.ts', import.meta.url), 'utf8'))
  .replace('export default ', '')

function createApp({ id = 'G-01SV8MRTCG', referrer = 'https://example.com/source?private=value#secret', dataLayer = [], initialPath = '/en/faq?checkout_id=private#auth', agent = false } = {}) {
  const hooks = new Map()
  const scripts = []
  let ready
  let title = 'FAQ | Webify.tools'
  const window = { location: new URL(`https://webify.tools${initialPath}`), dataLayer }
  const document = {
    title: 'Old title', referrer,
    createElement: tag => ({ tag }),
    head: { append: script => scripts.push(script) },
  }
  const nuxtApp = { isHydrating: true, hook: (name, callback) => hooks.set(name, callback) }
  runInNewContext(source, {
    window, document, URL,
    defineNuxtPlugin: setup => setup(nuxtApp),
    useAgentMode: () => ({ isAgentMode: { value: agent } }),
    useRuntimeConfig: () => ({ public: { gaMeasurementId: id } }),
    injectHead: () => ({ render: async () => { document.title = title } }),
    nextTick: async () => {},
    onNuxtReady: callback => { ready = callback },
  })
  const commands = () => window.dataLayer.map(command => Array.from(command))
  const views = () => commands().filter(command => command[0] === 'event' && command[1] === 'page_view')
  return {
    scripts, window, document, nuxtApp, hooks, commands, views,
    async hydrate() { nuxtApp.isHydrating = false; await ready() },
    async finish() { await hooks.get('page:finish')?.() },
    async navigate(url, nextTitle) {
      window.location = new URL(url)
      title = nextTitle
      await hooks.get('page:finish')?.()
    },
  }
}

test('agent documents register no tag, commands or tracking hooks even with a valid ID', () => {
  const app = createApp({ agent: true, initialPath: '/en/image-tools/compress-image?mode=agent' })
  assert.equal(app.scripts.length, 0)
  assert.equal(app.window.gtag, undefined)
  assert.equal(app.commands().length, 0)
  assert.equal(app.hooks.size, 0)
})

test('initial hydration queues one page view with the rendered title and sanitized addresses', async () => {
  const app = createApp()
  assert.equal(app.scripts.length, 1)
  assert.equal(app.scripts[0].async, true)
  assert.equal(app.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=G-01SV8MRTCG')
  for (const command of app.window.dataLayer) {
    assert.equal(Object.prototype.toString.call(command), '[object Arguments]')
  }
  const config = app.commands().find(command => command[0] === 'config')[2]
  assert.equal(config.send_page_view, false)
  assert.equal(config.page_location, 'https://webify.tools/en/faq')
  assert.equal(config.page_referrer, 'https://example.com/source')
  assert.equal(config.allow_google_signals, false)
  assert.equal(config.allow_ad_personalization_signals, false)
  await app.finish()
  assert.equal(app.views().length, 0)
  await app.hydrate()
  await app.finish()
  assert.equal(app.views().length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(app.views()[0][2])), {
    page_location: 'https://webify.tools/en/faq',
    page_path: '/en/faq',
    page_title: 'FAQ | Webify.tools',
    page_referrer: 'https://example.com/source',
    send_to: 'G-01SV8MRTCG',
  })
})

test('sensitive editors never initialize analytics and disable it across SPA navigation', async () => {
  for (const initialPath of [
    '/en/privacy-tools/sensitive-text-redactor', '/zh-cn/privacy-tools/sensitive-file-redactor',
    '/en/PRIVACY-TOOLS/SENSITIVE-TEXT-REDACTOR', '/ja/document-tools/document-field-extractor',
    '/es/document-tools/markdown-to-html',
    '/ja/qr-generator',
    '/zh-tw/local-llm-hardware-calculator',
    '/es/android-tv-debloat',
  ]) {
    const initial = createApp({ initialPath })
    assert.equal(initial.scripts.length, 0)
    assert.equal(initial.commands().length, 0)
    assert.equal(initial.window['ga-disable-G-01SV8MRTCG'], true)
  }
  const app = createApp()
  await app.hydrate()
  for (const [path, title] of [
    ['/en/privacy-tools/sensitive-text-redactor', 'Sensitive Text Redactor'],
    ['/en/document-tools/document-field-extractor', 'Document Field Extractor'],
    ['/en/document-tools/markdown-to-html', 'Markdown to HTML Converter'],
    ['/en/qr-generator', 'QR Generator'],
    ['/en/local-llm-hardware-calculator', 'Local LLM Hardware Calculator'],
    ['/en/android-tv-debloat', 'Android TV Debloat'],
  ]) {
    await app.navigate(`https://webify.tools${path}`, title)
    assert.equal(app.window['ga-disable-G-01SV8MRTCG'], true)
    assert.equal(app.views().length, 1)
  }
  await app.navigate('https://webify.tools/en/about', 'About')
  assert.equal(app.window['ga-disable-G-01SV8MRTCG'], false)
  assert.equal(app.views().length, 2)
})

test('SPA navigation updates titles and referrers; query/hash changes do not duplicate views', async () => {
  const app = createApp()
  await app.hydrate()
  await app.navigate('https://webify.tools/en/about?private=value#fragment', 'About | Webify.tools')
  await app.finish()
  assert.equal(app.views().length, 2)
  assert.equal(app.views()[1][2].page_title, 'About | Webify.tools')
  assert.equal(app.views()[1][2].page_referrer, 'https://webify.tools/en/faq')
  await app.navigate('https://webify.tools/en/about?other=value#different', 'About | Webify.tools')
  assert.equal(app.views().length, 2)
  await app.navigate('https://webify.tools/zh-cn/about', '关于 | Webify.tools')
  await app.navigate('https://webify.tools/en/faq', 'FAQ | Webify.tools')
  assert.equal(app.views().length, 4)
  assert.equal(app.views()[2][2].page_title, '关于 | Webify.tools')
  assert.equal(app.views()[3][2].page_referrer, 'https://webify.tools/zh-cn/about')
  const payload = JSON.stringify(app.commands())
  for (const sensitive of ['checkout_id', 'private', 'secret', '?', '#']) assert.equal(payload.includes(sensitive), false, sensitive)
})

test('blank or invalid measurement IDs do not load Google or register tracking', () => {
  for (const id of ['', ' ', 'not-a-GA-ID', 'G-unsafe?value']) {
    const app = createApp({ id })
    assert.equal(app.scripts.length, 0)
    assert.equal(app.window.dataLayer.length, 0)
    assert.equal(app.hooks.size, 0)
  }
})

test('tracking preserves an existing dataLayer and rejects non-web or malformed referrers', async () => {
  for (const referrer of ['', 'invalid', 'file:///private/example', 'javascript:alert(1)']) {
    const dataLayer = [{ existing: true }]
    const app = createApp({ id: ' G-01SV8MRTCG ', referrer, dataLayer })
    assert.equal(app.window.dataLayer, dataLayer)
    assert.deepEqual(dataLayer[0], { existing: true })
    await app.hydrate()
    assert.equal(app.views()[0][2].page_referrer, '')
  }
})
