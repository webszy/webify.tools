import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { decode } from 'fast-png'
import { chromium } from 'playwright-core'

const origin = process.argv[2] ?? 'http://localhost:3001'
const evidence = resolve(process.argv[3] ?? 'docs/audits/video-tools-review-2026-10-25')
mkdirSync(evidence, { recursive: true })
const temporary = mkdtempSync(join(tmpdir(), 'webify-video-review-'))
const fixtures = resolve('app/processing/video-contact-sheet/fixtures')
const spatial = join(temporary, 'webify-review-private-spatial.mp4')
const audio = join(temporary, 'webify-review-private-audio.mp4')
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=320x180:r=12:d=2', '-vf', 'drawbox=x=160:y=0:w=160:h=180:color=blue:t=fill', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', spatial])
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', spatial, '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:v', 'copy', '-c:a', 'aac', '-shortest', audio])
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({ executablePath: chrome, headless: true })
const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' })
await context.addInitScript(() => {
  window.__reviewUrls = new Set()
  window.__reviewDelayEncode = 0
  window.__reviewFailEncode = false
  const create = URL.createObjectURL.bind(URL)
  const revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = blob => { const url = create(blob); window.__reviewUrls.add(url); return url }
  URL.revokeObjectURL = url => { window.__reviewUrls.delete(url); revoke(url) }
  const toBlob = HTMLCanvasElement.prototype.toBlob
  HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
    if (window.__reviewFailEncode) { window.__reviewFailEncode = false; setTimeout(() => callback(null), 0); return }
    const delay = window.__reviewDelayEncode
    return toBlob.call(this, blob => { if (delay) setTimeout(() => callback(blob), delay); else callback(blob) }, ...args)
  }
})
const page = await context.newPage()
page.setDefaultTimeout(20000)
const report = { chrome, origin, browserVersion: browser.version(), checks: [], viewports: [], pageErrors: [], consoleErrors: [], unexpectedRequests: [], externalHosts: {} }
page.on('pageerror', error => report.pageErrors.push(error.stack ?? String(error)))
page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ text: message.text(), url: message.location().url }) })
page.on('request', request => {
  const url = request.url()
  if (!/^https?:/.test(url)) return
  const parsed = new URL(url)
  const body = request.postData() ?? ''
  if (/webify-review-private|private-video-marker/i.test(`${url}\n${body}`)) report.unexpectedRequests.push({ kind: 'private-file-name', url })
  if (parsed.origin !== origin) report.externalHosts[parsed.hostname] = (report.externalHosts[parsed.hostname] ?? 0) + 1
  if (!['GET', 'HEAD'].includes(request.method()) && !/^https:\/\/(?:[a-z0-9.-]+\.)?(?:google-analytics\.com\/|google\.com\/g\/collect)/.test(url)) report.unexpectedRequests.push({ kind: 'unexpected-upload', method: request.method(), url, bytes: body.length })
})
function pass(name) { report.checks.push(name); console.log(`PASS ${name}`) }
async function open(tool, locale = 'en') {
  await page.goto(`${origin}/${locale}/video-tools/${tool}`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
}
async function radio(name, value) { await page.locator(`label:has(input[name="${name}"][value="${value}"])`).click() }
async function range(selector, value) {
  await page.locator(selector).evaluate((input, next) => { input.value = String(next); input.dispatchEvent(new Event('input', { bubbles: true })) }, value)
}
async function seek(time) {
  await page.locator('.thumb-video').evaluate((video, next) => new Promise((resolveSeek, reject) => {
    video.pause()
    let timer
    const done = () => { if (!video.seeking && video.readyState >= 2) { clearTimeout(timer); video.removeEventListener('seeked', done); video.removeEventListener('loadeddata', done); resolveSeek() } }
    timer = setTimeout(() => reject(new Error('player seek timed out')), 10000)
    video.addEventListener('seeked', done)
    video.addEventListener('loadeddata', done)
    video.currentTime = next
    done()
  }), time)
}
async function capture(time) {
  await seek(time)
  await page.getByRole('button', { name: 'Select This Frame', exact: true }).click()
  await page.locator('.thumb-frame-canvas').waitFor()
  await page.waitForFunction(() => { const canvas = document.querySelector('.thumb-frame-canvas'); return canvas?.height === 180 || canvas?.height === 36 || canvas?.height === 320 })
}
async function generateThumbnail() {
  await page.getByRole('button', { name: 'Generate Thumbnail', exact: true }).click()
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Download Thumbnail' && !button.disabled))
}
async function downloadThumbnail(name) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download Thumbnail', exact: true }).click()])
  const path = join(evidence, name)
  await download.saveAs(path)
  return { path, name: download.suggestedFilename() }
}
async function imagePixels() {
  return page.locator('.thumb-frame-canvas').evaluate(canvas => ({ width: canvas.width, height: canvas.height, pixels: [...canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data] }))
}
async function layout(tool, width, state) {
  await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 })
  const geometry = await page.locator(`.${tool}-tool`).evaluate((root) => {
    const entrance = root.querySelector('[class$="-entrance"]')?.getBoundingClientRect()
    const badControls = [...root.querySelectorAll('button,input')].filter(element => {
      const rect = element.getBoundingClientRect()
      return rect.width > 5 && rect.height > 5 && (rect.left < -1 || rect.right > innerWidth + 1)
    }).map(element => element.textContent?.trim() || element.getAttribute('aria-label') || element.tagName)
    const badMetadata = [...root.querySelectorAll('[class$="-output"] dt')].filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.textContent.trim())
    return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, entrance: entrance ? { width: entrance.width, left: entrance.left, right: entrance.right } : undefined, badControls, badMetadata }
  })
  assert.ok(geometry.overflow <= 1, `${tool} ${state} ${width}: overflow ${geometry.overflow}`)
  assert.deepEqual(geometry.badControls, [], `${tool} ${state} ${width}: offscreen controls`)
  assert.deepEqual(geometry.badMetadata, [], `${tool} ${state} ${width}: overlapping output labels`)
  if (geometry.entrance) {
    assert.ok(geometry.entrance.width <= 960.5)
    assert.ok(Math.abs(geometry.entrance.left - (width - geometry.entrance.right)) <= 2, 'entrance must be centered')
  }
  report.viewports.push({ tool, width, state, ...geometry })
  await page.evaluate(() => window.scrollTo(0, 0))
  if (state === 'workspace' || width === 1440) await page.screenshot({ path: join(evidence, `${tool}-${state}-${width}.png`), fullPage: true, animations: 'disabled' })
}
async function imagePreview(width, name) {
  await page.setViewportSize({ width, height: 844 })
  const trigger = page.getByRole('button', { name: 'Preview', exact: true })
  await trigger.click()
  await page.getByRole('dialog').waitFor()
  await page.locator('.image-previewer .image-loader-image').waitFor({ state: 'visible' })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  await page.screenshot({ path: join(evidence, `${name}-modal-${width}.png`), animations: 'disabled' })
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Preview')
}
try {
  await open('video-thumbnail')
  await page.locator('.file-picker-input').setInputFiles({ name: 'not-video.txt', mimeType: 'text/plain', buffer: Buffer.from('private-video-marker') })
  assert.equal(await page.locator('.thumb-workspace').count(), 0)
  await page.locator('.file-picker-input').setInputFiles({ name: 'broken.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') })
  await page.locator('.thumb-stage-failed').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Generate Thumbnail', exact: true }).isDisabled(), true)
  await page.locator('.thumb-replace-input').setInputFiles(join(fixtures, 'colors.mp4'))
  await page.locator('.thumb-video').waitFor()
  await capture(2.25)
  await generateThumbnail()
  const blue = await downloadThumbnail('thumbnail-blue.png')
  const png = decode(readFileSync(blue.path))
  assert.equal(png.width, 320)
  assert.equal(png.height, 180)
  const offset = (90 * png.width + 160) * png.channels
  assert.ok(png.data[offset + 2] > 170 && png.data[offset] < 80, 'selected 2.25s frame must be blue')
  assert.equal(blue.name, 'colors-thumbnail.png')
  pass('Thumbnail rejects invalid/corrupt inputs, recovers, and downloads the selected real frame')

  await page.locator('.thumb-replace-input').setInputFiles(spatial)
  await page.locator('.thumb-video').waitFor()
  await capture(0)
  await radio('thumb-aspect', '9:16')
  const canvas = page.locator('.thumb-frame-canvas')
  await page.waitForFunction(() => document.querySelector('.thumb-frame-canvas')?.width < 110)
  const before = await canvas.evaluate(element => element.toDataURL())
  await canvas.focus()
  await page.keyboard.press('Shift+ArrowRight')
  await page.waitForFunction(value => document.querySelector('.thumb-frame-canvas')?.toDataURL() !== value, before)
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 45, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  await generateThumbnail()
  const raw = await imagePixels()
  const cropped = decode(readFileSync((await downloadThumbnail('thumbnail-crop.png')).path))
  assert.ok(Math.abs(cropped.width / cropped.height - 9 / 16) < 0.01)
  assert.equal(cropped.width, raw.width)
  assert.equal(cropped.height, raw.height)
  for (let index = 0; index < cropped.width * cropped.height; index++) {
    for (let channel = 0; channel < 3; channel++) assert.equal(cropped.data[index * cropped.channels + channel], raw.pixels[index * 4 + channel], 'export and preview pixels must match')
  }
  pass('Thumbnail crop supports keyboard and pointer movement; downloaded PNG matches preview pixels')

  for (const value of ['1:1', 'original', '16:9']) {
    await radio('thumb-aspect', value)
    await generateThumbnail()
    const pixels = await imagePixels()
    assert.ok(value === '1:1' ? pixels.width === pixels.height : pixels.width === 320 && pixels.height === 180)
  }
  await page.locator('.thumb-switch').click()
  await page.locator('#thumb-title-input').fill('<b>Plain 标题</b>')
  for (const value of ['top', 'center', 'bottom']) { await radio('thumb-title-position', value); await generateThumbnail() }
  for (const value of ['small', 'medium', 'large']) { await radio('thumb-title-size', value); await generateThumbnail() }
  for (const value of ['black', 'white']) { await radio('thumb-title-color', value); await generateThumbnail() }
  assert.equal(await page.locator('.thumb-frame b').count(), 0, 'title is plain canvas text')
  const titled = await downloadThumbnail('thumbnail-title.png')
  assert.ok(readFileSync(titled.path).length > readFileSync(blue.path).length)
  await page.locator('#thumb-title-input').fill('A'.repeat(80))
  await generateThumbnail()
  await radio('thumb-format', 'jpg')
  assert.equal(await page.getByRole('button', { name: 'Download Thumbnail', exact: true }).isDisabled(), true)
  await range('#thumb-quality', 50)
  await generateThumbnail()
  const jpeg = await downloadThumbnail('thumbnail-quality-50.jpg')
  assert.deepEqual([...readFileSync(jpeg.path).subarray(0, 3)], [255, 216, 255])
  const measured = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', jpeg.path], { encoding: 'utf8' }))
  assert.equal(measured.streams[0].width, 320)
  assert.equal(measured.streams[0].height, 180)
  await range('#thumb-quality', 95)
  await generateThumbnail()
  const higherQuality = await downloadThumbnail('thumbnail-quality-95.jpg')
  assert.notDeepEqual(readFileSync(higherQuality.path), readFileSync(jpeg.path), 'JPG quality must change the encoded bytes')
  pass('Thumbnail ratios, title positions/sizes/colors, plain text, JPG quality and stale download guard')

  await page.evaluate(() => { window.__reviewDelayEncode = 800 })
  await page.getByRole('button', { name: 'Generate Thumbnail', exact: true }).click()
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.waitForTimeout(950)
  assert.equal(await page.getByRole('button', { name: 'Download Thumbnail', exact: true }).isDisabled(), true)
  await page.evaluate(() => { window.__reviewDelayEncode = 0; window.__reviewFailEncode = true })
  await page.getByRole('button', { name: 'Generate Thumbnail', exact: true }).click()
  await page.locator('.thumb-error', { hasText: 'Unable to export' }).waitFor()
  await generateThumbnail()
  pass('Thumbnail cancellation rejects late encoding results; encoding failure recovers on retry')

  await page.evaluate(() => { window.__reviewDelayEncode = 800 })
  await page.getByRole('button', { name: 'Generate Thumbnail', exact: true }).click()
  await page.locator('.thumb-replace-input').setInputFiles(join(fixtures, 'tiny.mp4'))
  await page.locator('.thumb-info-name', { hasText: 'tiny.mp4' }).waitFor()
  await page.waitForTimeout(950)
  assert.equal(await page.getByRole('button', { name: 'Download Thumbnail', exact: true }).isDisabled(), true, 'replacement invalidates pending exports')
  await page.evaluate(() => { window.__reviewDelayEncode = 0 })
  await capture(0)
  await page.locator('#thumb-title-input').fill('界'.repeat(80))
  await page.locator('.thumb-error', { hasText: 'This title cannot fit' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Generate Thumbnail', exact: true }).isDisabled(), true)
  await page.locator('#thumb-title-input').fill('OK')
  await generateThumbnail()
  await imagePreview(320, 'thumb')
  await page.locator('.thumb-replace-input').setInputFiles(join(fixtures, 'tiny.mp4'))
  assert.equal(await page.locator('.thumb-replace-input').inputValue(), '')
  await page.waitForFunction(() => !document.querySelector('.thumb-frame-canvas'))
  assert.equal(await page.getByRole('button', { name: 'Download Thumbnail', exact: true }).isDisabled(), true)
  await page.locator('.thumb-replace-input').setInputFiles({ name: 'fake.mp4', mimeType: 'video/mp4', buffer: Buffer.from('broken') })
  await page.locator('.thumb-error').waitFor()
  assert.equal(await page.locator('.thumb-info-name').textContent(), 'tiny.mp4')
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Video Tools', exact: true }).click()
  await page.waitForFunction(() => !document.querySelector('.thumb-tool'))
  assert.equal(await page.evaluate(() => window.__reviewUrls.size), 0, 'thumbnail URLs must be released on SPA navigation')
  pass('Thumbnail tiny-video/text limits, same-file reselection, failed replacement, modal/Esc/focus and URL cleanup')

  await open('video-contact-sheet')
  await page.locator('.file-picker-input').setInputFiles({ name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('private-video-marker') })
  assert.equal(await page.locator('.sheet-workspace').count(), 0)
  await page.locator('.file-picker-input').setInputFiles({ name: 'fake.mp4', mimeType: 'video/mp4', buffer: Buffer.from('broken') })
  await page.locator('.sheet-stage-failed').waitFor()
  await page.locator('.sheet-replace-input').setInputFiles(join(fixtures, 'colors.mp4'))
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].find(button => button.textContent.includes('Generate Contact Sheet'))?.disabled)
  await page.getByRole('button', { name: 'Generate Contact Sheet', exact: true }).click()
  await page.locator('.sheet-result').waitFor()
  await radio('contact-sheet-columns', '5')
  assert.match(await page.locator('.sheet-result').getAttribute('alt'), /3 columns over 3 rows/)
  assert.equal(await page.getByRole('button', { name: 'Download Contact Sheet', exact: true }).isDisabled(), true)
  await imagePreview(390, 'sheet')
  await page.locator('.sheet-replace-input').setInputFiles({ name: 'fake.mp4', mimeType: 'video/mp4', buffer: Buffer.from('broken') })
  await page.locator('.sheet-error').waitFor()
  assert.equal(await page.locator('.sheet-info-name').textContent(), 'colors.mp4')
  await page.locator('.sheet-replace-input').setInputFiles(join(fixtures, 'colors.mp4'))
  await page.waitForFunction(() => !document.querySelector('.sheet-result'))
  assert.equal(await page.locator('.sheet-replace-input').inputValue(), '')
  pass('Contact Sheet corrupt-input recovery, truthful stale-image label, same-file replacement and image modal')

  for (const [tool, prefix] of [['video-mute', 'mute'], ['video-contact-sheet', 'sheet'], ['video-thumbnail', 'thumb']]) {
    await open(tool)
    for (const width of [1440, 768, 390, 320]) await layout(prefix, width, 'entry')
    const name = `webify-review-private-${'very-long-name-'.repeat(12)}.mp4`
    await page.locator('.file-picker-input').setInputFiles({ name, mimeType: 'video/mp4', buffer: readFileSync(tool === 'video-mute' ? audio : spatial) })
    if (prefix === 'mute') {
      await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.audioStatus === 'detected', undefined, { timeout: 120000 })
      await page.locator('[data-action="remove-audio"]').click()
      await page.locator('[data-action="download-video"]').waitFor({ timeout: 120000 })
      await page.locator('.mute-replace-input').setInputFiles({ name, mimeType: 'video/mp4', buffer: readFileSync(audio) })
      await page.waitForFunction(() => document.querySelector('.mute-workspace')?.dataset.audioStatus === 'detected', undefined, { timeout: 120000 })
      assert.equal(await page.locator('.mute-replace-input').inputValue(), '')
      assert.equal(await page.locator('[data-action="download-video"]').count(), 0)
      await page.locator('[data-action="remove-audio"]').click()
      await page.locator('[data-action="download-video"]').waitFor({ timeout: 120000 })
    } else if (prefix === 'sheet') {
      await page.getByRole('button', { name: 'Generate Contact Sheet', exact: true }).click()
      await page.locator('.sheet-result').waitFor({ timeout: 90000 })
    } else {
      await page.locator('.thumb-video').waitFor()
      await capture(0)
      await page.locator('.thumb-switch').click()
      await page.locator('#thumb-title-input').fill('Long title with 中文 and English for a narrow screen')
      await generateThumbnail()
    }
    for (const width of [1440, 768, 390, 320]) await layout(prefix, width, 'workspace')
    if (prefix !== 'mute') await imagePreview(320, prefix)
    pass(`${tool}: centered entrance and usable long-name/result layouts at 1440/768/390/320px`)
  }
  await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  for (const tool of ['video-mute', 'video-contact-sheet', 'video-thumbnail']) assert.ok(await page.locator(`a[href="/en/video-tools/${tool}"]`).count() > 0, `home links to ${tool}`)
  await page.getByRole('button', { name: 'Others', exact: true }).click()
  for (const tool of ['video-mute', 'video-contact-sheet', 'video-thumbnail']) assert.ok(await page.locator(`a[href="/en/video-tools/${tool}"]`).count() > 0)
  await page.keyboard.press('Control+k')
  const search = page.getByRole('searchbox', { name: 'Search tools', exact: true })
  await search.waitFor()
  await search.fill('Video Thumbnail Generator')
  await page.locator('.dockbar-launcher-surface a[href="/en/video-tools/video-thumbnail"]').waitFor()
  await page.keyboard.press('Escape')
  pass('Homepage All/Others and command search expose the three completed tools')
  assert.deepEqual(report.pageErrors, [])
  assert.deepEqual(report.unexpectedRequests, [])
  pass('No runtime exceptions, file names in requests, or unexpected uploads')
} catch (error) {
  report.failure = String(error.stack ?? error)
  report.failureUrl = page.url()
  report.failureText = (await page.locator('body').innerText().catch(() => '')).slice(0, 5000)
  await page.screenshot({ path: join(evidence, 'failure.png'), fullPage: true }).catch(() => {})
  throw error
} finally {
  writeFileSync(join(evidence, 'chrome-review.json'), JSON.stringify(report, null, 2))
  await browser.close()
  rmSync(temporary, { recursive: true, force: true })
}
