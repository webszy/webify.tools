import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { canonicalOrigin, closeBrowser, localOrigin, openTestPage } from './lib/local-e2e.mjs'

const origin = localOrigin(process.argv[2])
const canonical = canonicalOrigin()
const dir = mkdtempSync(join(tmpdir(), 'video-mute-e2e-'))
const locales = [
  ['en', 'Remove Audio from Video', 'Remove audio tracks from an MP4 or WebM video in your browser without re-encoding the picture.'],
  ['zh-cn', '去除视频音轨', '在浏览器中移除 MP4 或 WebM 视频的音轨，不重新编码画面。'],
  ['zh-tw', '移除影片音軌', '在瀏覽器中移除 MP4 或 WebM 影片的音軌，不重新編碼畫面。'],
  ['ja', '動画から音声を削除', 'MP4 または WebM の音声トラックを、映像を再エンコードせずブラウザで削除します。'],
  ['es', 'Quitar el audio de un vídeo', 'Quita las pistas de audio de un vídeo MP4 o WebM en el navegador, sin recodificar la imagen.'],
]

function run(command, args) {
  execFileSync(command, args, { stdio: 'pipe' })
}

function makeClip(path, args) {
  run('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...args, path])
}

const withAudio = join(dir, 'clip.mp4')
const mpeg4 = join(dir, 'mpeg4.mp4')
const vp8 = join(dir, 'vp8.webm')
const vp9 = join(dir, 'vp9.webm')
const silent = join(dir, 'silent.webm')
const damaged = join(dir, 'damaged.mp4')
const avi = join(dir, 'clip.avi')
const oversize = join(dir, 'big.mp4')
async function setup() {
  try {
    makeClip(withAudio, ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest'])
    makeClip(mpeg4, ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'mpeg4', '-c:a', 'aac', '-shortest'])
    makeClip(vp8, ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libvpx', '-b:v', '200k', '-c:a', 'libopus', '-shortest'])
    makeClip(vp9, ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=1', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-c:v', 'libvpx-vp9', '-b:v', '200k', '-c:a', 'libopus', '-shortest'])
    makeClip(silent, ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=12:duration=1', '-c:v', 'libvpx', '-b:v', '200k', '-an'])
    makeClip(avi, ['-f', 'lavfi', '-i', 'testsrc=size=64x64:rate=10:duration=0.3', '-c:v', 'mpeg4'])
    writeFileSync(damaged, readFileSync(withAudio).subarray(0, 80))
    writeFileSync(oversize, '')
    truncateSync(oversize, 101 * 1024 * 1024)
    return await openTestPage(origin, { viewport: { width: 1280, height: 800 } })
  }
  catch (error) {
    rmSync(dir, { recursive: true, force: true })
    throw error
  }
}

function probe(path) {
  return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }))
}

async function details(page) {
  return page.evaluate(() => ({
    phase: document.querySelector('.mute-workspace')?.dataset.phase ?? null,
    audio: document.querySelector('.mute-workspace')?.dataset.audioStatus ?? null,
    text: document.body.innerText.slice(0, 900),
  })).catch(error => String(error))
}

const { browser, page } = await setup()
const ffmpegUrls = []
const thirdPartyPosts = []
const leakedNames = []
const workers = []
const pageErrors = []
const coreRequest = /ffmpeg-core|\/ffmpeg\/0\.12\.10\/|@ffmpeg\/ffmpeg|@ffmpeg\/core/
const analyticsPost = /google-analytics\.com|google\.com\/g\/collect|googletagmanager\.com/
const fixtureName = /clip\.mp4|mpeg4\.mp4|vp8\.webm|vp9\.webm|silent\.webm|damaged\.mp4|big\.mp4|clip\.avi|-muted\./i
page.on('request', (request) => {
  const url = request.url()
  if (coreRequest.test(url)) ffmpegUrls.push(`${request.method()} ${url}`)
  const body = request.postData() ?? ''
  if (/^https?:/.test(url) && fixtureName.test(url + body)) leakedNames.push(new URL(url).pathname)
  if (new URL(url).origin === origin || request.method() === 'GET') return
  thirdPartyPosts.push({ method: request.method(), url, bytes: body.length })
})
page.on('worker', (worker) => workers.push(worker.url()))
page.setDefaultTimeout(20_000)
page.on('pageerror', (error) => {
  const stack = error.stack || error.message
  if (stack.includes('@vite/client')) return
  pageErrors.push(stack)
  console.log('PAGEERROR', stack)
})
const step = (message) => console.log('STEP', message)

try {
  for (const [code, name, description] of locales) {
    const response = await page.request.get(`${origin}/${code}/video-tools/video-mute`)
    assert.equal(response.status(), 200, code)
    const html = await response.text()
    assert.match(html, new RegExp(`<title>${name} \\| Webify</title>`))
    assert.match(html, new RegExp(`<h1[^>]*>${name}</h1>`))
    assert.ok(html.includes(description), `${code} description`)
    assert.match(html, /name="robots" content="index, follow"/)
    assert.equal(html.match(/rel="canonical" href="([^"]+)"/)?.[1], canonical + '/' + code + '/video-tools/video-mute')
    assert.doesNotMatch(html, /ffmpeg-core|@ffmpeg\/ffmpeg/)
    assert.doesNotMatch(html, /cross-origin-embedder-policy|cross-origin-opener-policy/i)
    assert.ok(html.includes('class="tool-facts"'), `${code} facts`)
  }

  const home = await page.request.get(`${origin}/en`)
  assert.doesNotMatch(await home.text(), /ffmpeg-core/)

  await page.goto(`${origin}/en`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  assert.equal(ffmpegUrls.length, 0, `homepage loaded ffmpeg: ${ffmpegUrls.join(', ')}`)

  await page.goto(`${origin}/en/video-tools/video-mute`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => Boolean(document.querySelector('#__nuxt')?.__vue_app__))
  await page.getByRole('heading', { level: 1, name: 'Remove Audio from Video' }).waitFor()
  assert.equal(ffmpegUrls.length, 0, `tool page loaded ffmpeg before a file: ${ffmpegUrls.join(', ')}`)
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'index, follow')

  step('upload and cancel')
  await page.locator('.mute-entrance input[type="file"]').setInputFiles(withAudio)
  await page.locator('[data-action="cancel-processing"]').click({ timeout: 10000, force: true })
  await page.getByText('Processing cancelled. The original video is still here.').waitFor()
  assert.equal(await page.locator('[data-action="download-video"]').count(), 0)
  assert.equal(await page.locator('.mute-filename').innerText(), 'clip.mp4')
  const cancelledUrls = ffmpegUrls.length

  step('retry analysis')
  await page.locator('[data-action="retry-engine"]').click()
  await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.audioStatus === 'detected', undefined, { timeout: 120000 })
  assert.ok(ffmpegUrls.length > cancelledUrls, 'retry did not request the engine')
  assert.ok(ffmpegUrls.some(url => url.includes('/ffmpeg/0.12.10/ffmpeg-core.js')))
  assert.ok(ffmpegUrls.some(url => url.includes('/ffmpeg/0.12.10/ffmpeg-core.wasm.gz')))
  assert.equal(ffmpegUrls.some(url => /ffmpeg-core\.wasm(?:$|\?)/.test(url)), false)
  for (const url of ffmpegUrls) {
    assert.ok(url.startsWith(`GET ${origin}/`), url)
    assert.doesNotMatch(url, /\/(?:en|zh-cn|zh-tw|ja|es)\/ffmpeg|unpkg|jsdelivr/)
  }
  assert.ok(workers.length > 0, 'FFmpeg worker did not start')
  assert.equal(await page.locator('[data-action="remove-audio"]').isDisabled(), false)
  const player = page.locator('video')
  assert.equal(await player.getAttribute('autoplay'), null)
  assert.equal(await player.evaluate((element) => element.muted), false)

  step('remove audio')
  await page.locator('[data-action="remove-audio"]').click()
  await page.locator('[data-action="download-video"]').waitFor({ timeout: 120000 })
  assert.equal(await page.locator('.mute-workspace').getAttribute('data-phase'), 'ready')
  assert.match(await page.locator('#mute-result-heading + .mute-status, .mute-card .mute-status').first().innerText(), /Audio track removed/)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-action="download-video"]').click(),
  ])
  assert.equal(download.suggestedFilename(), 'clip-muted.mp4')
  const outputPath = join(dir, download.suggestedFilename())
  await download.saveAs(outputPath)
  assert.equal(page.url(), `${origin}/en/video-tools/video-mute`)
  const output = probe(outputPath)
  const videos = output.streams.filter(stream => stream.codec_type === 'video')
  const audios = output.streams.filter(stream => stream.codec_type === 'audio')
  assert.equal(videos.length, 1)
  assert.equal(audios.length, 0)
  assert.equal(videos[0].codec_name, 'h264')
  assert.equal(Number(videos[0].width), 160)
  assert.equal(Number(videos[0].height), 120)
  run('ffmpeg', ['-v', 'error', '-i', outputPath, '-f', 'null', '-'])

  step('switch preview')
  async function choosePreview(label) {
    await page.locator('.mute-segment', { hasText: label }).locator('input').evaluate(element => element.click())
    await page.waitForFunction((name) => document.querySelector('.mute-segment.selected span')?.textContent?.trim() === name, label)
  }
  async function previewSnapshot() {
    return page.evaluate(() => ({
      src: document.querySelector('.mute-video')?.getAttribute('src') ?? '',
      title: document.querySelector('.mute-stage-title')?.textContent?.trim() ?? '',
    }))
  }
  await choosePreview('Original')
  const originalPreview = await previewSnapshot()
  await choosePreview('Result')
  const resultPreview = await previewSnapshot()
  console.log(`PREVIEW switch original=${originalPreview.title || 'video'} result=${resultPreview.title || 'video'}`)
  if (originalPreview.src && resultPreview.src) {
    assert.notEqual(originalPreview.src, resultPreview.src)
    assert.match(originalPreview.src, /^blob:/)
    assert.match(resultPreview.src, /^blob:/)
  }
  else {
    if (!originalPreview.src) assert.equal(originalPreview.title, 'Video preview unavailable')
    if (!resultPreview.src) assert.equal(resultPreview.title, 'Result preview unavailable')
  }
  assert.equal(await page.locator('[data-action="download-video"]').count(), 1)

  step('mpeg4')
  await page.locator('.mute-replace-input').setInputFiles(mpeg4)
  await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.audioStatus === 'detected', undefined, { timeout: 120000 })
  const previewBroken = await page.getByText('Video preview unavailable').count()
  await page.locator('[data-action="remove-audio"]').click()
  await page.locator('[data-action="download-video"]').waitFor({ timeout: 120000 })
  const [mpegDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-action="download-video"]').click(),
  ])
  assert.equal(mpegDownload.suggestedFilename(), 'mpeg4-muted.mp4')
  const mpegPath = join(dir, 'mpeg4-muted.mp4')
  await mpegDownload.saveAs(mpegPath)
  const mpegProbe = probe(mpegPath)
  assert.ok(mpegProbe.streams.some(stream => stream.codec_type === 'video' && stream.codec_name === 'mpeg4'))
  assert.equal(mpegProbe.streams.some(stream => stream.codec_type === 'audio'), false)
  const resultPreviewBroken = await page.getByText('Result preview unavailable').count()
  console.log(`PREVIEW mpeg4 inputUnavailable=${previewBroken > 0} resultUnavailable=${resultPreviewBroken > 0}`)

  for (const [label, file, codec] of [['vp8', vp8, 'vp8'], ['vp9', vp9, 'vp9']]) {
    step(label)
    await page.locator('.mute-replace-input').setInputFiles(file)
    await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.audioStatus === 'detected', undefined, { timeout: 120000 })
    await page.locator('[data-action="remove-audio"]').click()
    await page.locator('[data-action="download-video"]').waitFor({ timeout: 120000 })
    const [webmDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-action="download-video"]').click(),
    ])
    assert.equal(webmDownload.suggestedFilename(), `${label}-muted.webm`)
    const webmPath = join(dir, webmDownload.suggestedFilename())
    await webmDownload.saveAs(webmPath)
    const webmProbe = probe(webmPath)
    assert.ok(webmProbe.streams.some(stream => stream.codec_type === 'video' && stream.codec_name === codec))
    assert.equal(webmProbe.streams.some(stream => stream.codec_type === 'audio'), false)
    assert.equal(Number(webmProbe.streams.find(stream => stream.codec_type === 'video').width), 160)
    assert.equal(Number(webmProbe.streams.find(stream => stream.codec_type === 'video').height), 120)
  }

  step('silent')
  await page.locator('.mute-replace-input').setInputFiles(silent)
  await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.audioStatus === 'none', undefined, { timeout: 120000 })
  assert.equal(await page.locator('[data-action="remove-audio"]').isDisabled(), true)
  assert.equal(await page.locator('[data-action="download-video"]').count(), 0)
  assert.match(await page.locator('body').innerText(), /This video already has no audio track/)
  assert.doesNotMatch(await page.locator('body').innerText(), /Audio successfully removed/)

  step('damaged')
  await page.locator('.mute-replace-input').setInputFiles(damaged)
  await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.audioStatus === 'unable', undefined, { timeout: 120000 })
  assert.match(await page.locator('.mute-error').innerText(), /damaged or incomplete/)
  assert.equal(await page.locator('[data-action="download-video"]').count(), 0)
  assert.doesNotMatch(await page.locator('.mute-status').innerText(), /No audio track/)

  step('oversize')
  const wasmBeforeOversize = ffmpegUrls.length
  const expectedLimit = await page.evaluate(() => {
    const nav = navigator
    const mobile = nav.userAgentData?.mobile
    const memory = nav.deviceMemory
    const coarse = matchMedia('(pointer: coarse) and (max-width: 767px)').matches
    if (mobile === true || coarse) return 50
    if (typeof memory === 'number') return memory <= 4 ? 50 : 100
    if (mobile === false) return 100
    return 50
  })
  console.log(`DEVICE_LIMIT ${expectedLimit}MiB`)
  await page.locator('.mute-replace-input').setInputFiles(oversize)
  await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.oversize === 'true')
  assert.match(await page.locator('.mute-error').innerText(), new RegExp(`larger than the ${expectedLimit} MiB limit`))
  assert.equal(ffmpegUrls.length, wasmBeforeOversize)
  assert.equal(await page.locator('[data-action="download-video"]').count(), 0)
  assert.equal(await page.locator('[data-action="remove-audio"]').isDisabled(), true)

  step('avi')
  await page.locator('.mute-replace-input').setInputFiles(avi)
  await page.getByText('This file is not a supported MP4 or WebM video.').waitFor()
  assert.equal(await page.locator('.mute-filename').innerText(), 'big.mp4')

  step('narrow viewport')
  await page.setViewportSize({ width: 390, height: 844 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(overflow <= 1, `mobile viewport overflow ${overflow}px`)
  await page.locator('.mute-filename').waitFor()

  await page.goto(`${origin}/en/video-tools/video-frame-extractor`, { waitUntil: 'domcontentloaded' })
  const afterLeave = ffmpegUrls.length
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  assert.equal(ffmpegUrls.length, afterLeave, 'another tool requested ffmpeg')
  assert.deepEqual(leakedNames, [], 'a video file name was sent to a third party')
  for (const post of thirdPartyPosts) {
    assert.ok(post.bytes < 8000, `third-party body is large enough to be a video: ${post.bytes} ${post.url}`)
    assert.match(post.url, analyticsPost, `unexpected upload: ${post.method} ${post.url}`)
  }
  assert.deepEqual(pageErrors, [])
  console.log(`FFMPEG_REQUESTS ${ffmpegUrls.length}`)
  console.log(`WORKERS ${workers.join(' | ')}`)
}
catch (error) {
  console.log('FAILURE', JSON.stringify(await details(page)))
  console.log('FFMPEG', ffmpegUrls.join('\n'))
  console.log('WORKERS', workers.join('\n'))
  console.log('PAGEERRORS', pageErrors.join('\n'))
  throw error
}
finally {
  try { await closeBrowser(browser) }
  finally { rmSync(dir, { recursive: true, force: true }) }
}
