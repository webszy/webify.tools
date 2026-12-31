import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { open, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { chromeOptions, closeBrowser, evidenceDirectory, localOrigin } from './lib/local-e2e.mjs'
import { supportedLocales } from '../app/config/locales.ts'
import { formatTime } from '../app/processing/video-trimmer/range.ts'

const origin = localOrigin(process.argv[2] ?? 'http://localhost:3001')
const dir = evidenceDirectory('audio-trimmer')
const browser = await chromium.launch(chromeOptions())
const evidence = { browser: browser.version(), layouts: [], boundaries: [], errors: [] }
const marker = 'PRIVATE_AUDIO_'
const base = join(dir, marker + 'long-'.repeat(28))
const exec = args => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-n', ...args], { timeout: 15000, maxBuffer: 2 ** 22 })

async function session(mobile = false) {
  const page = await browser.newPage({ isMobile: mobile, hasTouch: mobile, viewport: { width: mobile ? 390 : 1440, height: 940 } })
  page.setDefaultTimeout(20000)
  page.on('pageerror', e => evidence.errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' || /hydration.*mismatch/i.test(m.text()) || m.text().includes(marker)) evidence.errors.push(m.text().slice(0, 160)) })
  await page.context().route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (request.method() !== 'GET' || request.postDataBuffer() || (request.url() + JSON.stringify(request.headers())).includes(marker)) evidence.errors.push('unexpected request')
    if (url.hostname === 'www.googletagmanager.com') return route.fulfill({ body: '', contentType: 'application/javascript' })
    if (url.origin !== origin) { evidence.errors.push(url.origin); return route.abort() }
    return route.continue()
  })
  const root = page.locator('[data-agent-tool=audio-trimmer]')
  const control = id => root.locator('[data-agent-id="' + id + '"]')
  const state = async name => {
    await page.waitForFunction(name => [name, 'error'].includes(document.querySelector('[data-agent-tool]')?.dataset.agentState), name)
    assert.equal(await root.getAttribute('data-agent-state'), name, await root.innerText())
  }
  async function load(locale) {
    await page.goto(origin + '/' + locale + '/audio-trimmer', { waitUntil: 'domcontentloaded' })
    await state('idle')
  }
  async function save() {
    await control('submit').click()
    await state('completed')
    const [item] = await Promise.all([page.waitForEvent('download'), control('download').click()])
    const path = await item.path()
    assert.ok(item.url().startsWith('blob:' + origin + '/'))
    const data = await readFile(path)
    assert.equal(data.length, Number(await root.getAttribute('data-agent-output-bytes')))
    return { path, data }
  }
  return { page, root, control, state, load, save }
}

async function matrix(locale, next) {
  const { page, root, control, state, load, save } = await session()
  const name = locale.code
  await load(name)
  async function layout(stage) {
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width === 320 ? 660 : 940 })
      const metrics = await root.evaluate(el => {
        const { x, width } = el.getBoundingClientRect()
        return { x, width, overflow: document.documentElement.scrollWidth - innerWidth, over: [...el.querySelectorAll('button, select, label, audio')].filter(c => c.getBoundingClientRect().right > innerWidth + 1 || c.getBoundingClientRect().left < -1).length }
      })
      assert.ok(metrics.width <= 960 && Math.abs(metrics.x * 2 + metrics.width - width) <= 2 && metrics.overflow <= 0 && !metrics.over, JSON.stringify(metrics))
      evidence.layouts.push({ name, stage, viewport: width, ...metrics })
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      if (name === 'zh-cn' || width === 320) await page.screenshot({ path: join(dir, [name, stage, width].join('-') + '.png'), fullPage: true, animations: 'disabled' })
    }
  }
  await layout('idle')
  await control('source-file').setInputFiles({ name: 'bad.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('broken') })
  await state('error')
  assert.ok(await root.getByRole('alert').innerText())
  await layout('error')
  const ext = ({ en: 'wav', 'zh-cn': 'mp3', ja: 'm4a', 'zh-tw': 'wav', es: 'mp3' })[name]
  await control('replace-input').setInputFiles(base + '.' + ext)
  await state('ready')
  await root.locator('.wave').waitFor()
  await control('replace-input').setInputFiles(base + '.' + ext)
  await state('ready')
  await root.locator('.wave').waitFor()
  await page.locator('[data-zoom]').selectOption({ label: '4×' })
  assert.ok(await root.locator('.viewport').evaluate(el => el.scrollWidth > el.clientWidth * 3))
  await page.locator('[data-zoom]').selectOption({ label: '1×' })
  await control('start').fill('00:00:01.000')
  await control('end').fill('00:00:03.000')
  await control('preview').click()
  await page.waitForFunction(() => {
    const a = document.querySelector('audio')
    return !a.paused && a.currentTime > 1.05
  })
  await control('preview').click()
  await control('format').selectOption(ext)
  const first = await save()
  const decoded = exec(['-i', first.path, '-ac', '1', '-ar', '48000', '-f', 's16le', 'pipe:1'])
  assert.ok(Math.abs(decoded.length / 96000 - 2) < 0.1)
  const before = []
  page.on('download', d => before.push(d))
  await root.evaluate(el => {
    const button = el.querySelector('[data-agent-id=download]')
    el.querySelector('[data-agent-id=fade-in]').click()
    button.click()
  })
  assert.equal(await control('download').count(), 0)
  await control('fade-in').uncheck()
  assert.equal(await control('download').count(), 0)
  await control('action-remove').check()
  await control('fade-out').check()
  assert.equal(before.length, 0)
  const second = await save()
  assert.ok(!second.data.equals(first.data))
  const pcm = exec(['-i', second.path, '-ac', '1', '-ar', '48000', '-f', 's16le', 'pipe:1'])
  assert.ok(Math.abs(pcm.length / 96000 - 2) < 0.1)
  assert.ok(pcm.subarray(-4096).every((_, i, buf) => i % 2 || Math.abs(buf.readInt16LE(i)) < 500))
  await layout('result')
  await page.setViewportSize({ width: 1440, height: 940 })
  await page.locator('header.sticky button[aria-label]').last().click()
  await page.getByRole('menuitem', { name: next.name, exact: true }).click()
  await page.waitForURL(origin + '/' + next.code + '/audio-trimmer')
  await page.locator('html[lang="' + next.htmlLang + '"]').waitFor({ state: 'attached' })
  assert.equal(await root.getAttribute('data-agent-state'), 'completed')
  await control('reset').click()
  await state('idle')
  if (name === 'en') {
    await page.goto(origin + '/en/audio-tools')
    const link = 'main a[href="/en/audio-trimmer"]'
    await page.locator(link).first().waitFor()
    await page.goto(origin + '/en/')
    await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
    await page.locator(link).first().waitFor()
    await page.locator('.home-filters').getByRole('button', { name: 'Audio', exact: true }).click()
    await page.locator('.home-filters [aria-pressed=true]').filter({ hasText: 'Audio' }).waitFor()
    await page.locator(link).first().waitFor()
    await page.locator('.dockbar-toggle').click()
    await page.locator('.dockbar-search input').fill('audio trimmer')
    await page.locator('a.dockbar-tool[href="/en/audio-trimmer"]').waitFor()
    evidence.discovery = true
  }
  console.log(name, ext, first.data.length, second.data.length)
  await page.close()
}

// Sparse PCM, with two seconds of identifiable audio near EOF. No large JS fixture buffer.
async function boundary(mobile) {
  const { page, root, control, state, load, save } = await session(mobile)
  const size = (mobile ? 100 : 200) * 1024 ** 2
  const path = join(dir, marker + size + '.wav')
  const start = Math.floor((size - 44) / 192000) - 3
  const pcm = exec(['-f', 'lavfi', '-i', 'sine=f=700:r=48000:d=2', '-ac', '2', '-f', 's16le', 'pipe:1'])
  const handle = await open(path, 'wx')
  try {
    const header = Buffer.alloc(44)
    header.write('RIFF')
    header.write('WAVEfmt ', 8)
    header.write('data', 36)
    for (const [offset, value] of [[4, size - 8], [16, 16], [24, 48000], [28, 192000], [40, size - 44]]) header.writeUInt32LE(value, offset)
    for (const [offset, value] of [[20, 1], [22, 2], [32, 4], [34, 16]]) header.writeUInt16LE(value, offset)
    await handle.write(header)
    await handle.write(pcm, 0, pcm.length, start * 192000 + 44)
    await handle.truncate(size + 1)
    await load('en')
    assert.equal(Number(await root.getAttribute('data-agent-byte-limit')), size)
    await control('source-file').setInputFiles(path)
    await state('error')
    await handle.truncate(size)
  } finally { await handle.close() }
  await page.evaluate(() => {
    window.metrics = { longTasks: [], frames: 0, maxFrameMs: 0 }
    new PerformanceObserver(list => window.metrics.longTasks.push(...list.getEntries().map(e => e.duration))).observe({ type: 'longtask' })
    let prev
    function measure(t) {
      if (prev) window.metrics.maxFrameMs = Math.max(window.metrics.maxFrameMs, t - prev)
      window.metrics.frames++
      prev = t
      requestAnimationFrame(measure)
    }
    requestAnimationFrame(measure)
  })
  await control('source-file').setInputFiles(path)
  await state('ready')
  await control('start').fill(formatTime(start * 1000))
  await control('end').fill(formatTime((start + 2) * 1000))
  await control('format').selectOption('wav')
  await root.locator('.wave').waitFor({ timeout: 90000 })
  const output = await save()
  const actual = exec(['-i', output.path, '-f', 's16le', 'pipe:1'])
  assert.ok(actual.equals(pcm))
  const metrics = await page.evaluate(() => window.metrics)
  assert.ok(metrics.frames > 0)
  evidence.boundaries.push({ size, mobile, start, ...metrics })
  console.log(size, metrics)
  await control('reset').click()
  await control('source-file').setInputFiles(path)
  await control('cancel').click()
  await state('cancelled')
  await page.close()
}
try {
  exec(['-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=4', base + '.wav'])
  for (const ext of ['mp3', 'm4a']) exec(['-i', base + '.wav', base + '.' + ext])
  if (!process.argv.includes('--matrix-only')) for (const mobile of [false, true]) await boundary(mobile)
  if (!process.argv.includes('--boundary-only')) for (const [i, locale] of supportedLocales.entries()) await matrix(locale, supportedLocales[(i + 1) % supportedLocales.length])
  assert.deepEqual(evidence.errors, [])
  evidence.passed = true
}
finally {
  await closeBrowser(browser)
  await writeFile(join(dir, 'report.json'), JSON.stringify(evidence, null, 2))
}
