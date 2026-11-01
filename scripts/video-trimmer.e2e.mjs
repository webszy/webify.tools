import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const origin = process.argv[2] ?? 'http://localhost:3001'
const evidence = resolve(process.argv[3] ?? 'docs/audits/video-trimmer-2026-11-01')
const localesOnly = process.argv.includes('--locales-only')
const focused = process.argv.includes('--focused')
const stabilityOnly = process.argv.includes('--stability-only')
mkdirSync(evidence, { recursive: true })
mkdirSync(join(evidence, 'downloads'), { recursive: true })
const temporary = mkdtempSync(join(tmpdir(), 'webify-trimmer-'))
const report = { browser: 'Google Chrome', origin, cases: [], exports: [], layouts: [], screenshots: [], pageErrors: [], consoleErrors: [], failedRequests: [], external: [], nonGet: [], wasmRequests: 0 }
const native = (cmd, args, encoding = 'utf8') => execFileSync(cmd, args, { encoding, maxBuffer: 8 * 1024 * 1024 })
function fixture(name, codec = 'libx264', audio = true, offset = 0) {
  const path = join(temporary, `private-trimmer-fixture-${name}`)
  const webm = name.endsWith('.webm')
  native('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', "color=c=red:s=160x120:r=24:d=12,drawbox=c=green:t=fill:enable='gte(t,4)*lt(t,8)',drawbox=c=blue:t=fill:enable='gte(t,8)'",
    ...(audio ? ['-itsoffset', String(offset), '-f', 'lavfi', '-i', "aevalsrc='0.12*sin(2*PI*if(lt(t,4),440,if(lt(t,8),880,1320))*t)':s=48000:d=12"] : []),
    '-c:v', codec, ...(codec === 'libx264' ? ['-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-g', '48', '-bf', '2', '-sc_threshold', '0'] : webm ? ['-b:v', '120k', '-g', '48', ...(codec === 'libvpx-vp9' ? ['-deadline', 'realtime', '-cpu-used', '8'] : [])] : []),
    ...(audio ? ['-c:a', webm ? 'libopus' : 'aac'] : ['-an']), '-t', '12', '-metadata', 'title=private-trimmer-metadata', path])
  return path
}
const mp4 = fixture('colors.mp4')
const webm = fixture('colors.webm', 'libvpx')
const vp9 = fixture('vp9.webm', 'libvpx-vp9')
const silent = fixture('silent.mp4', 'libx264', false)
const offsetAudio = fixture('offset.mp4', 'libx264', true, 0.25)
const rotated = join(temporary, 'private-trimmer-fixture-rotated.mp4')
native('ffmpeg', ['-v', 'error', '-i', mp4, '-c', 'copy', '-metadata:s:v:0', 'rotate=90', rotated])
const mp3Audio = join(temporary, 'private-trimmer-fixture-mp3.mp4')
native('ffmpeg', ['-v', 'error', '-i', mp4, '-c:v', 'copy', '-c:a', 'libmp3lame', mp3Audio])
const vorbisAudio = join(temporary, 'private-trimmer-fixture-vorbis.webm')
native('ffmpeg', ['-v', 'error', '-i', webm, '-c:v', 'copy', '-c:a', 'vorbis', '-ac', '2', '-strict', 'experimental', vorbisAudio])
const unsupported = fixture('mpeg4.mp4', 'mpeg4')
const short = join(temporary, 'private-trimmer-fixture-short.mp4')
native('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-t', '3.5', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', short])
const corrupt = join(temporary, 'private-trimmer-fixture-corrupt.mp4')
writeFileSync(corrupt, readFileSync(mp4).subarray(0, 70))
function probe(path) { return JSON.parse(native('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path])) }
function pcm(path) {
  return native('ffmpeg', ['-v', 'error', '-i', path, '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], null)
}
function audioWindow(bytes, time, length = 0.08) {
  const start = Math.round(time * 48000)
  const count = Math.min(Math.round(length * 48000), bytes.length / 4 - start)
  let energy = 0; let crossings = 0; let previous = 0
  for (let i = 0; i < count; i++) {
    const value = bytes.readFloatLE((start + i) * 4)
    energy += value * value
    if (i && value >= 0 && previous < 0) crossings++
    previous = value
  }
  return { rms: Math.sqrt(energy / count), frequency: crossings / (count / 48000) }
}
function sourceTime(time, segments) {
  let cursor = time
  for (const [start, end] of segments) { if (cursor < end - start) return start + cursor; cursor -= end - start }
  return segments.at(-1)[1] - 0.01
}
function frameColor(path, time) {
  const bytes = native('ffmpeg', ['-v', 'error', '-ss', String(time), '-i', path, '-frames:v', '1', '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], null)
  assert.equal(bytes.length, 3, `frame at ${time}`)
  assert.ok(Math.max(...bytes) > 40, 'unexpected black frame')
  return ['red', 'green', 'blue'][[...bytes].indexOf(Math.max(...bytes))]
}
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true, hasTouch: true })
await context.route('**/*', async route => {
  const url = new URL(route.request().url())
  if (url.origin !== origin && !['blob:', 'data:'].includes(url.protocol)) {
    report.external.push(url.origin + url.pathname)
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' })
  }
  else await route.continue()
})
await context.addInitScript(() => {
  const urls = new Set(); const workers = new Set(); const pending = []
  const create = URL.createObjectURL.bind(URL); const revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = value => { const url = create(value); urls.add(url); return url }
  URL.revokeObjectURL = url => { urls.delete(url); revoke(url) }
  const NativeWorker = window.Worker
  window.Worker = class extends NativeWorker {
    constructor(...args) { super(...args); workers.add(this) }
    terminate() { workers.delete(this); super.terminate() }
    postMessage(message, ...args) {
      if (window.__holdTrim && message.type === 'EXEC' && message.data?.args?.includes('-filter_complex')) {
        pending.push(() => { if (workers.has(this)) super.postMessage(message, ...args) })
      }
      else super.postMessage(message, ...args)
    }
  }
  window.__trimmerResources = { urls, workers }
  window.__releaseTrim = () => { window.__holdTrim = false; pending.splice(0).forEach(send => send()) }
})
const page = await context.newPage()
page.setDefaultTimeout(30000)
page.on('pageerror', error => report.pageErrors.push(error.stack ?? error.message))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()) })
page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }))
page.on('request', request => {
  assert.doesNotMatch(request.url() + (request.postData() ?? ''), /private-trimmer-(?:fixture|metadata)/)
  if (request.url().includes('ffmpeg-core.wasm.gz')) report.wasmRequests++
  if (request.method() !== 'GET') report.nonGet.push({ method: request.method(), url: request.url(), bytes: request.postDataBuffer()?.length ?? 0 })
})
const root = page.locator('.trimmer-tool')
const phase = () => root.getAttribute('data-phase')
async function settled() { await page.waitForFunction(() => document.querySelector('.trimmer-tool')?.dataset.busy === 'false', undefined, { timeout: 180000 }) }
async function open(locale = 'en') {
  await page.goto(`${origin}/${locale}/video-trimmer`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  assert.equal(await page.locator('h1').count(), 1)
}
async function upload(path, replace = true) {
  await page.locator(replace ? '[data-action="replace-input"]' : '.trimmer-entrance input[type=file]').setInputFiles(path)
  await settled()
}
async function range(start, end) {
  // Set end first when moving the whole range past its previous end.
  const currentEnd = await page.locator('#trim-end').inputValue()
  if (start >= currentEnd) { await page.locator('#trim-end').fill(end); await page.locator('#trim-start').fill(start) }
  else { await page.locator('#trim-start').fill(start); await page.locator('#trim-end').fill(end) }
}
const tc = seconds => {
  const ms = Math.round(seconds * 1000)
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`
}
async function screenshot(name) {
  const path = join(evidence, `${name}.png`)
  await page.evaluate(() => scrollTo(0, 0))
  await page.screenshot({ path, fullPage: true })
  report.screenshots.push(path)
}
async function layout(locale, state, capture = false) {
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.evaluate(() => document.fonts.ready)
    const box = await page.evaluate(() => ({ html: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
    assert.ok(box.html <= width + 1 && box.body <= width + 1, JSON.stringify({ locale, state, width, box }))
    if (state === 'entry') {
      const entrance = await page.locator('.trimmer-entrance').boundingBox()
      assert.ok(entrance.width <= 960.1 && Math.abs(entrance.x + entrance.width / 2 - width / 2) < 2)
    }
    for (const control of await root.locator('button:visible, input[type=text]:visible, select:visible').all()) {
      const bounds = await control.boundingBox()
      assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= width + 1, JSON.stringify({ locale, state, width, bounds, text: await control.textContent() }))
      assert.ok(bounds.height >= 43.9, JSON.stringify({ locale, state, width, bounds }))
    }
    assert.doesNotMatch(await root.innerText(), /pages\.trimmer\.|tools\.video-trimmer\.|\{(?:size|seconds)\}/)
    if (capture && (locale === 'en' || width === 320)) await screenshot(`${locale}-${state}-${width}`)
    report.layouts.push({ locale, state, width, passed: true })
  }
}
async function exportVideo(name, expected, sourceSegments, { fast = false, audio = true, container = 'mp4', checkContent = true } = {}) {
  assert.equal(await page.locator('[data-action="trim"]').isDisabled(), false, await root.innerText())
  await page.locator('[data-action="trim"]').click()
  await settled()
  assert.equal(await phase(), 'completed', await root.innerText())
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download"]').click()])
  assert.ok(download.suggestedFilename().endsWith(`-trimmed.${container}`))
  const path = join(evidence, 'downloads', `${name}.${container}`)
  await download.saveAs(path)
  const actual = probe(path)
  const video = actual.streams.find(stream => stream.codec_type === 'video')
  const audios = actual.streams.filter(stream => stream.codec_type === 'audio')
  assert.equal(audios.length, audio ? 1 : 0)
  if (!fast) assert.equal(video.codec_name, 'h264')
  const actualDuration = Number(video.duration ?? actual.format.duration)
  assert.ok(Math.abs(actualDuration - expected) <= (fast ? 1 : 0.12), JSON.stringify({ name, actualDuration, expected }))
  native('ffmpeg', ['-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'])
  const packets = JSON.parse(native('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_packets', '-show_entries', 'packet=dts_time,flags', '-of', 'json', path])).packets
  assert.ok(packets[0].flags.includes('K'), 'output starts with a decodable keyframe')
  for (let i = 1; i < packets.length; i++) assert.ok(Number(packets[i].dts_time) >= Number(packets[i - 1].dts_time), 'monotonic timestamps')
  const media = await page.locator('.trimmer-result video').evaluate(async video => {
    video.muted = true; await video.play()
    await new Promise(resolve => setTimeout(resolve, 120))
    const result = { error: video.error?.code, width: video.videoWidth, duration: video.duration, current: video.currentTime }
    video.pause(); return result
  })
  assert.ok(!media.error && media.width > 0 && media.current > 0)
  const audioBytes = audio ? pcm(path) : undefined
  const samples = []
  for (let time = 0.15; time < actualDuration - 0.15; time += 0.25) {
    const color = frameColor(path, time)
    const original = sourceTime(time, sourceSegments)
    // Skip frame/sample boundary neighborhoods for source-content comparison.
    if (checkContent && Math.abs(original - 4) > (fast ? 0.35 : 0.15) && Math.abs(original - 8) > (fast ? 0.35 : 0.15)) {
      assert.equal(color, original < 4 ? 'red' : original < 8 ? 'green' : 'blue', `${name} at ${time} => source ${original}`)
      if (audioBytes && !fast) {
        const measured = audioWindow(audioBytes, time)
        assert.ok(measured.rms > 0.02, `${name}: unexpected silence at ${time}`)
        assert.ok(Math.abs(measured.frequency - (original < 4 ? 440 : original < 8 ? 880 : 1320)) < 50, JSON.stringify({ name, time, original, measured }))
      }
    }
    samples.push({ time: Number(time.toFixed(3)), color })
  }
  assert.ok(Math.abs(Number(media.duration) - actualDuration) < 0.3)
  report.exports.push({ name, path, expected, actualDuration, video: video.codec_name, audio: audios[0]?.codec_name ?? null, fast, playable: true, monotonicTimestamps: true, samples })
  return path
}

try {
  if (!localesOnly && !stabilityOnly) {
    await open()
    assert.equal(report.wasmRequests, 0, 'engine must load on demand')
    await upload(mp4, false)
    assert.equal(await phase(), 'ready', await root.innerText())
    const wasmAfterLoad = report.wasmRequests
    await page.locator('[data-mode="precise"]').check()
    await range(tc(1.25), tc(4.75))
    await exportVideo('free-keep-precise', 3.5, [[1.25, 4.75]])
    await page.locator('[data-trim-action="remove"]').check()
    assert.ok(await page.locator('[data-mode="fast"]').isDisabled())
    await range(tc(2), tc(8))
    await exportVideo('free-remove-middle', 6, [[0, 2], [8, 12]])
    await page.locator('[data-selection="fixed"]').check()
    await page.locator('#trim-preset').selectOption('5000')
    await page.locator('#trim-start').fill(tc(3))
    assert.equal(await page.locator('#trim-end').inputValue(), tc(8))
    await page.locator('[data-trim-action="keep"]').check()
    await exportVideo('fixed-keep-precise', 5, [[3, 8]])
    await page.locator('[data-trim-action="remove"]').check()
    await exportVideo('fixed-remove-precise', 7, [[0, 3], [8, 12]])
    await page.locator('#trim-start').fill(tc(11))
    assert.equal(await page.locator('#trim-start').inputValue(), tc(7))
    assert.equal(await page.locator('#trim-end').inputValue(), tc(12))
    await page.locator('#trim-end').fill(tc(6))
    assert.equal(await page.locator('#trim-start').inputValue(), tc(1))
    await page.locator('[data-selection="free"]').check()
    assert.equal(await page.locator('#trim-end').inputValue(), tc(6))
    await range(tc(0), tc(3))
    await exportVideo('remove-start', 9, [[3, 12]])
    await range(tc(8), tc(12))
    await exportVideo('remove-end', 8, [[0, 8]])
    await range(tc(0), tc(12))
    assert.ok(await page.locator('[data-action="trim"]').isDisabled(), 'cannot remove entire video')
    await page.locator('[data-trim-action="keep"]').check()
    await range(tc(2.125), tc(2.625))
    await exportVideo('subsecond-precise', 0.5, [[2.125, 2.625]])
    await page.locator('[data-selection="fixed"]').check()
    await page.locator('#trim-preset').selectOption('custom')
    await page.locator('#trim-custom').fill(tc(0.333))
    assert.equal(await page.locator('[data-value="selected-duration"]').innerText(), tc(0.333))
    await exportVideo('fixed-custom-milliseconds', 0.333, [[2.125, 2.458]])
    await page.locator('#trim-custom').fill(tc(15))
    assert.ok(await page.locator('[data-action="trim"]').isDisabled())
    await page.locator('#trim-custom').fill(tc(0.333))
    await page.locator('[data-selection="free"]').check()
    await range(tc(1.25), tc(4.75))
    await page.locator('[data-mode="fast"]').check()
    await exportVideo('fast-mp4-keyframe', 4.75, [[0, 4.75]], { fast: true })
    assert.equal(report.wasmRequests, wasmAfterLoad, 'reuse one loaded core across edits and exports')
    for (const [input, name, fast] of [[webm, 'webm-fast', true], [webm, 'webm-precise', false], [vp9, 'vp9-fast', true], [vp9, 'vp9-precise', false], [silent, 'silent-precise', false], [mp3Audio, 'mp3-precise', false], [vorbisAudio, 'vorbis-precise', false], [rotated, 'rotated-precise', false], [rotated, 'rotated-fast', true]]) {
      await upload(input)
      assert.equal(await phase(), 'ready', await root.innerText())
      await range(tc(2), tc(6))
      await page.locator(`[data-mode="${fast ? 'fast' : 'precise'}"]`).check()
      await exportVideo(name, 4, [[2, 6]], { fast, audio: input !== silent, container: fast && input.endsWith('.webm') ? 'webm' : 'mp4' })
      if (input === silent) {
        await page.locator('[data-trim-action="remove"]').check()
        await exportVideo('silent-remove', 8, [[0, 2], [6, 12]], { audio: false })
      }
    }
    await upload(offsetAudio)
    await page.locator('[data-mode="precise"]').check()
    await range(tc(0), tc(2))
    const offsetResult = await exportVideo('audio-offset', 2, [[0, 2]], { checkContent: false })
    const offsetBytes = pcm(offsetResult)
    assert.ok(audioWindow(offsetBytes, 0.05).rms < 0.001, 'preserve intentional audio delay')
    assert.ok(audioWindow(offsetBytes, 0.4).rms > 0.02)
    const lowFps = join(temporary, 'private-trimmer-fixture-1fps.mp4')
    native('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:size=160x120:rate=1:duration=12', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=12', '-c:v', 'libx264', '-c:a', 'aac', '-t', '12', lowFps])
    await upload(lowFps)
    await page.locator('[data-trim-action="remove"]').check()
    await range(tc(1.2), tc(8.6))
    const lowOutput = await exportVideo('low-fps-remove-audio-continuity', 4.6, [[0, 1.2], [8.6, 12]], { checkContent: false })
    const lowAudio = pcm(lowOutput)
    for (let time = 0.15; time < 4.4; time += 0.05) assert.ok(audioWindow(lowAudio, time, 0.03).rms > 0.02, `low-fps silence at ${time}`)
    await page.locator('[data-trim-action="keep"]').check()
    await range(tc(1.2), tc(1.5))
    await exportVideo('low-fps-subsecond', 0.3, [[1.2, 1.5]], { checkContent: false })

    // Playback preview boundaries and deletion skip are verified on the source.
    await upload(mp4)
    await range(tc(1), tc(1.5))
    await page.locator('[data-action="preview"]').click()
    await page.waitForFunction(() => { const video = document.querySelector('.trimmer-source video'); return video?.paused && video.currentTime >= 1.45 })
    const previewEnd = await page.locator('.trimmer-source video').evaluate(video => video.currentTime)
    assert.ok(Math.abs(previewEnd - 1.5) < 0.15)
    await range(tc(0.3), tc(10))
    await page.locator('[data-trim-action="remove"]').check()
    await page.locator('[data-action="preview"]').click()
    await page.waitForFunction(() => document.querySelector('.trimmer-source video')?.currentTime >= 10)
    await page.locator('[data-action="preview"]').click()
    report.cases.push('keep-preview-stops; remove-preview-skips')

    await range(tc(2), tc(7))
    const handle = page.locator('.timeline-handle.start')
    await handle.focus(); await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('#trim-start').inputValue(), tc(2.1))
    await handle.focus(); await page.keyboard.press('Shift+ArrowLeft')
    assert.equal(await page.locator('#trim-start').inputValue(), tc(1.1))
    const track = await page.locator('[data-timeline]').boundingBox()
    const windowBox = await page.locator('.timeline-window').boundingBox()
    await page.mouse.move(windowBox.x + windowBox.width / 2, windowBox.y + 22)
    await page.mouse.down(); await page.mouse.move(windowBox.x + windowBox.width / 2 + track.width / 12, windowBox.y + 22, { steps: 5 }); await page.mouse.up()
    assert.ok(Math.abs(Number(await page.locator('#trim-start').inputValue().then(value => value.slice(6))) - 2.1) < 0.05)
    await page.setViewportSize({ width: 390, height: 1000 })
    await handle.scrollIntoViewIfNeeded()
    const touchBox = await handle.boundingBox()
    const beforeTouch = await page.locator('#trim-start').inputValue()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchBox.x + 22, y: touchBox.y + 20 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchBox.x + 36, y: touchBox.y + 20 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
    assert.notEqual(await page.locator('#trim-start').inputValue(), beforeTouch, 'touch drag updates selection')
    report.cases.push('mouse-window-drag; native-touch-handle; keyboard-100ms-and-1s')
    await page.locator('#trim-start').fill('99:99:99.999')
    assert.ok(await page.locator('[data-action="trim"]').isDisabled())
    await page.locator('#trim-start').fill(tc(1))
    await upload(short)
    await page.locator('[data-selection="fixed"]').check()
    assert.equal(await page.locator('#trim-preset option:disabled').count(), 5)
    await upload(corrupt); assert.equal(await page.locator('[data-trim-error]').getAttribute('data-trim-error'), 'corrupt')
    await upload(unsupported); assert.equal(await page.locator('[data-trim-error]').getAttribute('data-trim-error'), 'unsupported')
    await upload(mp4); await upload(mp4)
    assert.equal(await phase(), 'ready')
    await page.locator('[data-mode="precise"]').check()
    await page.evaluate(() => { window.__holdTrim = true })
    await page.locator('[data-action="trim"]').click()
    await page.locator('[data-action="cancel"]').waitFor()
    await page.locator('[data-action="cancel"]').click()
    assert.equal(await phase(), 'cancelled')
    await page.evaluate(() => window.__releaseTrim())
    await range(tc(1), tc(3))
    await exportVideo('cancel-recovery', 2, [[1, 3]])
    await page.locator('[data-action="reset"]').click()
    await page.waitForFunction(() => window.__trimmerResources.urls.size === 0 && window.__trimmerResources.workers.size === 0)
    report.cases.push('same-file-reselection; invalid-time; short-presets-disabled; corrupt-and-unsupported-recovery; cancel-retry; reset-cleans-workers-and-urls')
  }

  if (!focused && !stabilityOnly) {
    for (const locale of ['en', 'zh-cn', 'zh-tw', 'ja', 'es']) {
      await open(locale)
      await layout(locale, 'entry', true)
      // Deterministically pause the worker message to inspect every viewport
      // during processing. The real FFmpeg job executes after release.
      const longName = { name: `private-trimmer-fixture-${'长い動画名と説明'.repeat(12)}.mp4`, mimeType: 'video/mp4', buffer: readFileSync(mp4) }
      await upload(longName, false)
      assert.equal(await phase(), 'ready', await root.innerText())
      await page.locator('[data-selection="fixed"]').check()
      await page.locator('#trim-preset').selectOption('custom')
      await page.locator('#trim-custom').fill(tc(5))
      await layout(locale, 'ready', locale === 'en')
      await page.locator('[data-trim-action="remove"]').check()
      await page.evaluate(() => { window.__holdTrim = true })
      await page.locator('[data-action="trim"]').click()
      await page.locator('.trimmer-status progress').waitFor()
      await page.waitForFunction(() => document.querySelector('.trimmer-status p')?.textContent?.trim())
      await layout(locale, 'processing', true)
      await page.evaluate(() => window.__releaseTrim())
      await settled()
      assert.equal(await phase(), 'completed', await root.innerText())
      await layout(locale, 'completed', true)
      await page.locator('[data-action="download"]').click()
      await upload(corrupt)
      assert.equal(await phase(), 'error')
      await layout(locale, 'error', true)
      await upload(mp4)
      assert.equal(await phase(), 'ready')
      // The locale chooser must retain the tool route.
      await page.setViewportSize({ width: 1440, height: 1000 })
      await page.locator('header button[aria-label]').click()
      const target = locale === 'en' ? 'zh-cn' : 'en'
      await page.locator(`[role="menuitem"][href="/${target}/video-trimmer"]`).click()
      await page.waitForURL(`**/${target}/video-trimmer`)
      report.cases.push(`language-switch-${locale}-to-${target}`)
    }
    await page.goto(`${origin}/en/video-tools`, { waitUntil: 'networkidle' })
    assert.ok(await page.locator('a[href="/en/video-trimmer"]').count() > 0)
    await page.goto(`${origin}/`, { waitUntil: 'networkidle' })
    assert.ok(await page.locator('a[href="/en/video-trimmer"]').count() > 0)
    await page.keyboard.press('Meta+k')
    const search = page.getByRole('combobox').or(page.locator('input[type=search]')).first()
    await search.fill('Video Trimmer')
    assert.ok(await page.locator('a[href="/en/video-trimmer"]').count() > 0)
    report.cases.push('category-home-command-discovery')
  }
  if (stabilityOnly) {
    await open()
    await page.route('**/ffmpeg-core.wasm.gz', route => route.fulfill({ status: 200, body: 'invalid engine payload' }))
    await upload(mp4, false)
    assert.equal(await page.locator('[data-trim-error]').getAttribute('data-trim-error'), 'engine')
    await page.unroute('**/ffmpeg-core.wasm.gz')
    await page.locator('[data-action="retry"]').click()
    await settled()
    assert.equal(await phase(), 'ready')
    report.cases.push('engine-load-failure-and-retry')
    await page.locator('[data-action="reset"]').click()
    const transfer = await page.evaluateHandle(bytes => {
      const data = new DataTransfer()
      data.items.add(new File([new Uint8Array(bytes)], 'private-trimmer-fixture-dropped.mp4', { type: 'video/mp4' }))
      return data
    }, [...readFileSync(mp4)])
    await page.locator('.file-picker').dispatchEvent('drop', { dataTransfer: transfer })
    await transfer.dispose()
    await settled()
    assert.equal(await phase(), 'ready')
    report.cases.push('native-file-drop')
    await page.locator('[data-action="replace-input"]').setInputFiles({ name: 'empty.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(0) })
    await settled()
    assert.equal(await page.locator('[data-trim-error]').getAttribute('data-trim-error'), 'empty')
    await page.locator('[data-action="replace-input"]').setInputFiles({ name: 'fake.mp4', mimeType: 'video/mp4', buffer: Buffer.from('<script>not a video</script>') })
    await settled()
    assert.equal(await page.locator('[data-trim-error]').getAttribute('data-trim-error'), 'unsupported')
    report.cases.push('empty-file-and-spoofed-mp4-signature')
    const large = join(temporary, 'private-trimmer-fixture-active-cancellation.mp4')
    native('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=24:duration=20', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', large])
    await upload(large)
    await page.locator('[data-mode="precise"]').check()
    // Record actual dispatch to the worker, without holding or delaying it.
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage
      Worker.prototype.postMessage = function (message, ...args) {
        if (message.type === 'EXEC' && message.data?.args?.includes('-filter_complex')) window.__actualTrimDispatched = true
        return post.call(this, message, ...args)
      }
    })
    await page.locator('[data-action="trim"]').click()
    await page.waitForFunction(() => window.__actualTrimDispatched === true)
    assert.equal(await root.getAttribute('data-busy'), 'true')
    await page.locator('[data-action="cancel"]').click()
    assert.equal(await phase(), 'cancelled')
    await page.waitForFunction(() => window.__trimmerResources.workers.size === 0)
    assert.equal(await page.locator('[data-action="download"]').count(), 0)
    await upload(mp4)
    await page.locator('[data-mode="precise"]').check()
    await range(tc(1), tc(3))
    await exportVideo('active-cancel-recovery', 2, [[1, 3]])
    await page.locator('#trim-start').fill('99:99:99.999')
    await page.locator('[data-trim-action="remove"]').check()
    assert.ok(await page.locator('[data-action="trim"]').isDisabled(), 'action changes do not hide an invalid time')
    await page.locator('#trim-start').fill(tc(1))
    await page.locator('[data-selection="fixed"]').check()
    await page.locator('#trim-preset').selectOption('custom')
    await page.locator('#trim-custom').fill(tc(15))
    await page.locator('#trim-start').fill(tc(2))
    assert.ok(await page.locator('[data-action="trim"]').isDisabled(), 'moving start does not hide an invalid custom duration')
    await page.locator('[data-action="reset"]').click()
    await page.waitForFunction(() => window.__trimmerResources.urls.size === 0 && window.__trimmerResources.workers.size === 0)
    report.cases.push('cancel-actively-running-720p-wasm-and-recover; invalid-input-mode-switches; reset-cleanup')
  }
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.consoleErrors, [])
  assert.deepEqual(report.nonGet, [])
  report.passed = true
}
catch (error) {
  report.failure = error.stack ?? error.message
  await screenshot('failure').catch(() => {})
  throw error
}
finally {
  writeFileSync(join(evidence, focused ? 'chrome-focused.json' : localesOnly ? 'chrome-locales.json' : stabilityOnly ? 'chrome-stability.json' : 'chrome-report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ passed: report.passed ?? false, exports: report.exports.length, layouts: report.layouts.length, cases: report.cases, failure: report.failure }))
  await browser.close()
  rmSync(temporary, { recursive: true, force: true })
}
