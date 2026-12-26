import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { chromeOptions, localOrigin } from './lib/local-e2e.mjs'

const origin = localOrigin(process.argv[2])
const evidence = process.argv[3] ?? 'docs/audits/video-loudness-2026-10-29'
mkdirSync(evidence, { recursive: true })
const directory = mkdtempSync(join(tmpdir(), 'webify-loudness-'))
const focused = process.argv.includes('--focused')
const offlineOnly = process.argv.includes('--offline-only')
const report = { failedRequests: [], consoleErrors: [], origin, browser: 'Google Chrome', cases: [], downloads: [], requests: [], blockedExternal: [], errors: [], screenshots: [] }
const run = (command, args) => execFileSync(command, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
function clip(name, audio, options = []) {
  const file = join(directory, `private-loudness-fixture-${name}`)
  const webm = name.endsWith('.webm')
  run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=6', ...audio,
    '-c:v', webm ? 'libvpx' : 'libx264', ...(webm ? ['-b:v', '150k'] : ['-preset', 'ultrafast', '-pix_fmt', 'yuv420p']),
    ...(audio.length ? ['-c:a', webm ? 'libopus' : 'aac'] : ['-an']), ...options, '-shortest', file])
  return file
}
const tone = ['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=6']
const quiet = clip('quiet.mp4', tone, ['-af', 'loudnorm=I=-24:TP=-2:LRA=11', '-ar', '48000'])
const loud = clip('loud.mp4', tone, ['-af', 'loudnorm=I=-10:TP=-2:LRA=11', '-ar', '48000'])
const webm = clip('quiet.webm', tone, ['-af', 'loudnorm=I=-24:TP=-2:LRA=11', '-ar', '48000'])
const vp9 = clip('vp9.webm', tone, ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-af', 'loudnorm=I=-24:TP=-2:LRA=11', '-ar', '48000'])
const noAudio = clip('no-audio.mp4', [])
const silent = clip('silent.mp4', ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=mono:d=6'])
const multi = clip('multi.mp4', [...tone, '-f', 'lavfi', '-i', 'sine=frequency=880:duration=6'], ['-map', '0:v', '-map', '1:a', '-map', '2:a', '-af', 'loudnorm=I=-24:TP=-2:LRA=11', '-ar', '48000'])
const defaultSecond = clip('default-second.mp4', [...tone, '-f', 'lavfi', '-i', 'sine=frequency=880:duration=6'], ['-map', '0:v', '-map', '1:a', '-map', '2:a', '-filter:a:0', 'loudnorm=I=-24:TP=-2:LRA=11', '-filter:a:1', 'loudnorm=I=-10:TP=-2:LRA=11', '-disposition:a:0', '0', '-disposition:a:1', 'default', '-ar', '48000'])
const peak = clip('peak.mp4', ['-f', 'lavfi', '-i', "aevalsrc='0.02*sin(2*PI*440*t)+if(lt(mod(t,1),0.002),0.8,0)':s=48000:d=6"])
const corrupt = join(directory, 'private-loudness-fixture-corrupt.mp4')
writeFileSync(corrupt, readFileSync(quiet).subarray(0, 70))
const unknown = join(directory, 'private-loudness-fixture-unknown.mp4')
const unknownBytes = readFileSync(quiet)
const audioTag = unknownBytes.lastIndexOf(Buffer.from('mp4a'))
assert.ok(audioTag > 0)
unknownBytes.write('zzzz', audioTag)
const audioDescriptor = unknownBytes.lastIndexOf(Buffer.from('esds'))
assert.ok(audioDescriptor > 0)
unknownBytes.write('zzzz', audioDescriptor)
writeFileSync(unknown, unknownBytes)
const unsupported = clip('mpeg4.mp4', tone, ['-c:v', 'mpeg4'])
function probe(path) { return JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path])) }
// spawnSync retains stderr for independent loudness verification.
const { spawnSync } = await import('node:child_process')
function reading(path, audioMap = '0:a:0') {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-i', path, '-map', audioMap, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const match = result.stderr.match(/\{\s*"input_i"[\s\S]*?\}/)
  assert.ok(match, result.stderr)
  return JSON.parse(match[0])
}
function videoHash(path) { return run('ffmpeg', ['-v', 'error', '-i', path, '-map', '0:v:0', '-c:v', 'copy', '-f', 'hash', '-hash', 'sha256', '-']).trim() }

const browser = await chromium.launch(chromeOptions())
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true })
if (!offlineOnly) await context.route('**/*', async route => {
  const request = route.request()
  const url = new URL(request.url())
  if (url.origin !== origin) {
    report.blockedExternal.push(url.origin + url.pathname)
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  }
  else await route.continue()
})
const page = await context.newPage()
await page.addInitScript(() => {
  const active = new Set()
  const create = URL.createObjectURL.bind(URL)
  const revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = blob => { const url = create(blob); active.add(url); return url }
  URL.revokeObjectURL = url => { active.delete(url); revoke(url) }
  window.__activeLoudnessUrls = active
})
page.setDefaultTimeout(30_000)
page.on('requestfailed', r => report.failedRequests.push({ url: r.url(), failure: r.failure() }))
page.on('console', m => { if(m.type() === 'error') report.consoleErrors.push(m.text()) })
page.on('pageerror', error => { if (!error.stack?.includes('@vite/client')) report.errors.push(error.stack ?? error.message) })
page.on('request', request => {
  if (!request.url().startsWith(origin)) return
  const body = request.postData() ?? ''
  assert.doesNotMatch(request.url() + body, /private-loudness-fixture/)
  if (request.method() !== 'GET') report.requests.push({ method: request.method(), url: request.url(), bodyLength: body.length })
})
async function current() { return page.locator('.loudness-tool').getAttribute('data-phase') }
async function settle() {
  await page.waitForFunction(() => document.querySelector('.loudness-tool')?.getAttribute('data-busy') === 'false', undefined, { timeout: 150_000 })
}
async function upload(file, replace = true) {
  await page.locator(replace ? '[data-action="replace-input"]' : '.loudness-entrance input[type=file]').setInputFiles(file)
  await settle()
}
async function processVideo() {
  assert.equal(await page.locator('[data-action="process"]').isDisabled(), false)
  await page.evaluate(() => {
    window.__loudnessStages = []
    const root = document.querySelector('.loudness-tool')
    const observer = new MutationObserver(() => {
      const phase = root.dataset.phase
      const label = root.querySelector('.loudness-status p')?.textContent ?? ''
      if (label && !window.__loudnessStages.some(entry => entry.phase === phase)) window.__loudnessStages.push({ phase, label })
      if (root.querySelector('[data-action="download"]')) observer.disconnect()
    })
    observer.observe(root, { attributes: true, childList: true, subtree: true })
  })
  await page.locator('[data-action="process"]').click()
  await page.locator('[data-action="download"]').waitFor({ timeout: 180_000 })
  await settle()
  report.phases ??= []
  report.phases.push({ url: page.url(), stages: await page.evaluate(() => window.__loudnessStages) })
}
async function screenshot(name) {
  const path = `${evidence}/${name}.png`
  await page.evaluate(() => scrollTo(0, 0))
  await page.screenshot({ path, fullPage: true })
  report.screenshots.push(path)
}
async function responsive(locale, mode, state, capture = false) {
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
    assert.ok(overflow.document <= width + 1 && overflow.body <= width + 1, JSON.stringify({ locale, mode, state, width, overflow }))
    if (state === 'entry') {
      const box = await page.locator('.loudness-entrance').boundingBox()
      assert.ok(box.width <= 960.1, JSON.stringify(box))
      assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 2, JSON.stringify(box))
    }
    for (const button of await page.locator('.loudness-tool button:visible, .loudness-tool select:visible, .loudness-tool input[type=number]:visible').all()) {
      const box = await button.boundingBox()
      assert.ok(box.x >= -1 && box.x + box.width <= width + 1, `${locale}/${mode}/${state}/${width}: ${await button.textContent()}`)
    }
    if (capture && (locale === 'en' || width === 320)) await screenshot(`${mode}-${locale}-${state}-${width}`)
    report.cases.push({ locale, mode, state, width, passed: true })
  }
}
async function verifyDownload(source, mode, name, target = -16, exact = true) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download"]').click()])
  assert.ok(download.suggestedFilename().includes(`.${mode === 'increase' ? 'increased' : 'decreased'}.`))
  const output = offlineOnly
    ? join(evidence, mode + '-' + name + '.mp4')
    : join(directory, name + (source.endsWith('.webm') ? '.webm' : '.mp4'))
  await download.saveAs(output)
  const input = probe(source)
  const result = probe(output)
  assert.ok(readFileSync(output).length > 100)
  const v = result.streams.find(stream => stream.codec_type === 'video')
  const inputVideo = input.streams.find(stream => stream.codec_type === 'video')
  assert.equal(v.codec_name, inputVideo.codec_name)
  assert.equal(v.width, inputVideo.width)
  assert.equal(v.height, inputVideo.height)
  assert.equal(result.streams.filter(stream => stream.codec_type === 'audio').length, 1)
  assert.equal(Number(result.streams.find(stream => stream.codec_type === 'audio').sample_rate), 48000)
  assert.ok(Math.abs(Number(result.format.duration) - Number(input.format.duration)) <= 0.25)
  assert.equal(videoHash(output), videoHash(source), 'video packet bytes must be unchanged')
  run('ffmpeg', ['-v', 'error', '-i', output, '-f', 'null', '-'])
  const primary = input.streams.find(stream => stream.codec_type === 'audio' && stream.disposition?.default) ?? input.streams.find(stream => stream.codec_type === 'audio')
  const before = reading(source, `0:${primary.index}`)
  const after = reading(output)
  assert.ok(mode === 'increase' ? Number(after.input_i) > Number(before.input_i) : Number(after.input_i) < Number(before.input_i))
  assert.ok(Number(after.input_tp) <= -1.5, JSON.stringify(after))
  if (exact) assert.ok(Math.abs(Number(after.input_i) - target) <= 0.5, JSON.stringify(after))
  const displayed = await page.locator('[data-value="actual"]').innerText()
  const displayedNumber = Number(displayed.replace(/−/g, '-').match(/-?\d+(?:[.,]\d+)?/)?.[0]?.replace(',', '.'))
  assert.ok(Math.abs(displayedNumber - Number(after.input_i)) <= 0.11, `${displayed} vs ${after.input_i}`)
  report.downloads.push({ name, mode, target, before: before.input_i, actual: after.input_i, truePeak: after.input_tp, codec: v.codec_name, bytes: readFileSync(output).length, videoUnchanged: true })
}

try {
  for (const locale of (focused || offlineOnly ? [] : ['en', 'zh-cn', 'zh-tw', 'ja', 'es'])) {
    for (const mode of ['increase', 'decrease']) {
      console.log('LOCALE', locale, mode)
      await page.goto(`${origin}/${locale}/video-tools/${mode}-video-volume`, { waitUntil: 'networkidle' })
      await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
      assert.equal(await page.locator('h1').count(), 1)
      assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'index, follow')
      await responsive(locale, mode, 'entry', true)
      await page.setViewportSize({ width: 1440, height: 1000 })
      await upload(mode === 'increase' ? quiet : loud, false)
      assert.equal(await current(), 'ready', await page.locator('.loudness-tool').innerText())
      await responsive(locale, mode, 'analyzed', locale === 'en')
      await processVideo()
      await responsive(locale, mode, 'result', true)
      await verifyDownload(mode === 'increase' ? quiet : loud, mode, `${locale}-${mode}`)
      await upload(noAudio)
      assert.equal(await page.locator('[data-loudness-error]').getAttribute('data-loudness-error'), 'no-audio')
      await responsive(locale, mode, 'error')
    }
  }
  if (!offlineOnly) {
  await page.goto(`${origin}/en/video-tools/increase-video-volume`, { waitUntil: 'networkidle' })
  await upload(quiet, false)
  await page.locator('[data-setting="preset"]').selectOption('-23')
  assert.equal(await page.locator('[data-action="process"]').isDisabled(), false)
  await page.locator('[data-setting="preset"]').selectOption('custom')
  await page.locator('[data-setting="target"]').fill('-30')
  assert.equal(await page.locator('[data-action="process"]').isDisabled(), true)
  await page.locator('[data-setting="target"]').fill('-24')
  assert.equal(await page.locator('[data-action="process"]').isDisabled(), true)
  await page.locator('[data-setting="target"]').fill('-40')
  assert.equal(await page.locator('[data-action="process"]').isDisabled(), true)
  await page.locator('[data-setting="target"]').fill('')
  assert.equal(await page.locator('[data-action="process"]').isDisabled(), true)
  await page.locator('[data-setting="target"]').fill('-18')
  await processVideo()
  await verifyDownload(quiet, 'increase', 'custom-target', -18)
  for (const player of await page.locator('.loudness-stage video').all()) {
    await player.evaluate(async video => { assertBrowser(video.muted === false); await video.play(); function assertBrowser(condition) { if (!condition) throw new Error('preview must have audio enabled') } })
    await page.waitForFunction(element => element.currentTime > 0.1, await player.elementHandle())
    await player.evaluate(video => video.pause())
  }
  const longName = '非常长的视频文件名称-'.repeat(15) + '.mp4'
  await upload({ name: longName, mimeType: 'video/mp4', buffer: readFileSync(quiet) })
  assert.equal(await page.locator('.tool-page-file-row h3').first().getAttribute('title'), longName)
  await responsive('en', 'increase', 'long-name', true)
  for (const [file, code] of [[silent, 'silent'], [corrupt, 'corrupt'], [unknown, 'analysis-failed'], [unsupported, 'unsupported']]) {
    console.log('INVALID', code)
    await upload(file)
    assert.equal(await page.locator('[data-loudness-error]').getAttribute('data-loudness-error'), code, await page.locator('.loudness-tool').innerText())
    assert.equal(await page.locator('[data-action="download"]').count(), 0)
  }
  console.log('WebM and multi-track')
  await upload(webm)
  await page.locator('[data-setting="preset"]').selectOption('-16')
  await processVideo()
  await verifyDownload(webm, 'increase', 'webm')
  await upload(vp9)
  await processVideo()
  await verifyDownload(vp9, 'increase', 'vp9-webm')
  await upload(multi)
  assert.ok((await page.locator('.loudness-tool').innerText()).includes('audio'))
  await processVideo()
  await verifyDownload(multi, 'increase', 'multi')
  console.log('Peak constraint')
  await upload(peak)
  await processVideo()
  await verifyDownload(peak, 'increase', 'peak-constrained', -16, false)
  console.log('Default audio track differs from first track')
  await page.goto(`${origin}/en/video-tools/decrease-video-volume`, { waitUntil: 'networkidle' })
  await upload(defaultSecond, false)
  assert.ok(Number((await page.locator('[data-value="original"]').innerText()).match(/-?[\d.]+/)[0]) > -11)
  await processVideo()
  await verifyDownload(defaultSecond, 'decrease', 'default-second-audio')
  await page.goto(`${origin}/en/video-tools/increase-video-volume`, { waitUntil: 'networkidle' })
  await upload(quiet, false)
  console.log('Same-file, cancel, replace, reset')
  await upload(quiet)
  await upload(quiet)
  await page.locator('[data-action="process"]').click()
  await page.locator('[data-action="cancel"]').evaluate(button => button.click())
  await settle()
  assert.equal(await page.locator('[data-action="download"]').count(), 0)
  if (await page.locator('[data-action="retry"]').count()) {
    await page.locator('[data-action="retry"]').click()
    await settle()
  }
  await processVideo()
  await page.locator('[data-action="replace-input"]').setInputFiles(loud)
  await settle()
  assert.equal(await page.locator('[data-action="process"]').isDisabled(), true)
  assert.equal(await page.locator('[data-action="download"]').count(), 0)
  await page.locator('[data-action="reset"]').first().click()
  await page.locator('.loudness-entrance').waitFor()
  assert.equal(await page.evaluate(() => window.__activeLoudnessUrls.size), 0, 'reset must release all page/engine object URLs')
  assert.equal(page.workers().length, 0, 'reset must terminate the FFmpeg Worker')
  await upload({ name: 'empty.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(0) }, false)
  assert.equal(await page.locator('[data-loudness-error]').getAttribute('data-loudness-error'), 'empty')
  await upload(quiet, false)
  await page.locator('[data-action="replace-input"]').evaluate(input => {
    const files = new DataTransfer()
    files.items.add(new File(Array(101).fill(new Uint8Array(1024 * 1024)), 'large.mp4', { type: 'video/mp4' }))
    input.files = files.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })
  assert.equal(await page.locator('[data-loudness-error]').getAttribute('data-loudness-error'), 'too-large')
  const drop = await page.evaluateHandle(bytes => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(bytes)], 'dropped.mp4', { type: 'video/mp4' }))
    return transfer
  }, [...readFileSync(quiet)])
  await page.locator('.file-picker').dispatchEvent('drop', { dataTransfer: drop })
  await settle()
  assert.equal(await current(), 'ready')
  await drop.dispose()
  await page.locator('[data-action="reset"]').click()
  await page.locator('.loudness-entrance input[type=file]').setInputFiles(quiet)
  await page.locator('[data-action="cancel"]').evaluate(button => button.click())
  await settle()
  assert.equal(await page.locator('[data-loudness-error]').getAttribute('data-loudness-error'), 'cancelled')
  await upload(quiet)
  await page.locator('[data-action="process"]').click()
  await page.locator('[data-action="replace-input"]').setInputFiles(loud)
  await settle()
  assert.ok(Number((await page.locator('[data-value="original"]').innerText()).match(/-?[\d.]+/)[0]) > -11)
  assert.equal(await page.locator('[data-action="download"]').count(), 0, 'old job must not publish after replacement')
  await page.locator('[data-action="reset"]').click()
  console.log('Engine loading failure and recovery')
  const failedContext = await browser.newContext()
  await failedContext.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
  const unavailable = route => route.fulfill({ status: 503, body: 'unavailable' })
  await failedContext.route('**/video-loudness-sw.js*', unavailable)
  await failedContext.route('**/ffmpeg-core.wasm.gz', unavailable)
  const failedPage = await failedContext.newPage()
  await failedPage.goto(`${origin}/en/video-tools/increase-video-volume`, { waitUntil: 'networkidle' })
  await failedPage.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  await failedPage.locator('.loudness-entrance input[type=file]').setInputFiles(quiet)
  await failedPage.locator('[data-loudness-error="engine-failed"]').waitFor({ timeout: 60_000 })
  await failedContext.unroute('**/video-loudness-sw.js*', unavailable)
  await failedContext.unroute('**/ffmpeg-core.wasm.gz', unavailable)
  await failedPage.locator('[data-action="retry"]').click()
  await failedPage.waitForFunction(() => document.querySelector('.loudness-tool')?.dataset.phase === 'ready', undefined, { timeout: 120_000 })
  await failedContext.close()
  report.engineFailureRecovery = true
  console.log('Registry discovery and language switching')
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' })
  for (const mode of ['increase', 'decrease']) assert.ok(await page.locator(`.tools-home a[href="/en/video-tools/${mode}-video-volume"]`).count())
  await page.locator('.home-filters button').filter({ hasText: /^Video$/ }).click()
  for (const mode of ['increase', 'decrease']) assert.ok(await page.locator(`.tools-home a[href="/en/video-tools/${mode}-video-volume"]`).count())
  await page.keyboard.press('Meta+k')
  await page.locator('.dockbar-launcher input[type=search]').fill('Increase Video Volume')
  await page.locator('.dockbar-launcher a[href="/en/video-tools/increase-video-volume"]').waitFor()
  await page.keyboard.press('Escape')
  await page.goto(`${origin}/en/video-tools`, { waitUntil: 'networkidle' })
  for (const mode of ['increase', 'decrease']) assert.ok(await page.locator(`a[href="/en/video-tools/${mode}-video-volume"]`).count())
  report.discovery = true
  await page.goto(`${origin}/en/video-tools/increase-video-volume`, { waitUntil: 'networkidle' })
  for (const [code, label] of [['zh-cn', '简体中文'], ['zh-tw', '繁體中文'], ['ja', '日本語'], ['es', 'Español'], ['en', 'English']]) {
    await page.locator('header button[aria-label]').last().click()
    await page.getByRole('menuitem', { name: label, exact: true }).click()
    await page.waitForURL(`${origin}/${code}/video-tools/increase-video-volume`)
    await page.waitForFunction(expected => document.documentElement.lang === expected, ({ 'zh-cn': 'zh-CN', 'zh-tw': 'zh-TW' })[code] ?? code)
  }
  report.languageSwitching = true
  }
  const mode = process.argv.includes('--decrease') ? 'decrease' : 'increase'
  const source = mode === 'increase' ? quiet : loud
  const path = '/en/video-tools/' + mode + '-video-volume'
  if (offlineOnly) {
    await page.goto(origin + path, { waitUntil: 'networkidle' })
    await page.evaluate(() => caches.open('webify-video-loudness-v1').then(() => true))
  }
  console.log('Offline reload and processing', mode)
  await upload(source, false)
  await page.locator('[data-offline-ready="true"]').waitFor({ timeout: 45_000 })
  report.cacheInventory = await page.evaluate(async () => {
    const worker = navigator.serviceWorker.controller
    if (worker?.state !== 'activated') throw new Error('service worker inactive')
    const build = new URL(worker.scriptURL).searchParams.get('build')
    if (!build || await caches.has('webify-video-loudness-v1')) throw new Error('wrong cache version')
    return (await (await caches.open('webify-video-loudness-' + build)).keys()).map(r => r.url)
  })
  assert.ok(report.cacheInventory.includes(origin + path))
  for (const required of [/\/worker-[\w-]+\.js$/, /\/ffmpeg-core\.js$/, /\/ffmpeg-core\.wasm\.gz$/]) {
    assert.ok(report.cacheInventory.some(url => required.test(url)))
  }
  assert.ok(report.cacheInventory.every(url => url.startsWith(origin + '/') && !/[?#]|\/api\/|private-loudness-fixture/.test(url)))
  report.disableHttpCache = process.argv.includes('--no-http-cache')
  if (report.disableHttpCache) {
    const session = await context.newCDPSession(page)
    await session.send('Network.enable')
    await session.send('Network.setCacheDisabled', { cacheDisabled: true })
  }
  await context.setOffline(true)
  const navigation = await page.reload({ waitUntil: 'domcontentloaded' })
  assert.ok(navigation.fromServiceWorker())
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  await page.locator('[data-offline-ready="true"]').waitFor()
  for (const [index, target] of [mode === 'increase' ? -18 : -20, -16].entries()) {
    await upload(source, index > 0)
    assert.equal(await current(), 'ready', await page.locator('.loudness-tool').innerText())
    await page.locator('[data-setting="preset"]').selectOption('custom')
    await page.locator('[data-setting="target"]').fill(String(target))
    await processVideo()
    await verifyDownload(source, mode, 'offline-' + index, target)
  }
  await context.setOffline(false)
  assert.deepEqual(report.errors, [])
  report.passed = true
  console.log('PASS', report.cases.length, 'responsive cases;', report.downloads.length, 'verified downloads')
}
finally {
  writeFileSync(`${evidence}/chrome${offlineOnly ? '-offline' : focused ? '-focused' : ''}-results.json`, JSON.stringify(report, null, 2))
  await browser.close()
  rmSync(directory, { recursive: true, force: true })
}
