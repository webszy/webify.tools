import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { supportedLocales } from '../app/config/locales.ts'
import { faceBlurTools, faceBlurUi } from '../app/i18n/face-blur.ts'

const origin = new URL(process.argv[2] ?? 'http://localhost:3001').origin
const evidence = process.argv[3] ?? join(tmpdir(), 'webify-face-blur-evidence')
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
const report = { chrome: browser.version(), passed: [], layouts: [], detections: {}, pageErrors: [], consoleErrors: [], runtimeNotices: [], requests: [] }
const privateName = 'private-face-fixture'
const model = '/models/face-detector/1/blaze_face_short_range.tflite'
const fixtures = new URL('./fixtures/face-blur/', import.meta.url)
const photo = async name => ({ name: `${privateName}-${name}.jpg`, mimeType: 'image/jpeg', buffer: await readFile(new URL(`${name}.jpg`, fixtures)) })
const portrait = await photo('portrait')
const group = await photo('group')
const profile = await photo('profile')
const unexpected = []

async function newContext() {
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } })
  const page = await context.newPage()
  context.on('request', (request) => {
    const url = new URL(request.url())
    if (!['http:', 'https:'].includes(url.protocol)) return
    const telemetry = url.protocol === 'https:'
      && (url.hostname === 'www.googletagmanager.com' && ['/gtag/js', '/td', '/a'].includes(url.pathname)
        || ['www.google.com', 'www.google-analytics.com', 'region1.google-analytics.com'].includes(url.hostname) && url.pathname === '/g/collect')
    const body = request.postData()
    const method = request.method()
    const sensitive = url.href.includes(privateName) || body?.includes(privateName)
    if (sensitive || (!telemetry && (url.origin !== origin || !['HEAD', 'GET'].includes(method) || body))) {
      unexpected.push({ method, origin: url.origin, path: sensitive ? '[fixture data]' : url.pathname })
    }
    if (url.pathname.startsWith('/models/') || url.pathname.startsWith('/wasm/mediapipe/')) report.requests.push(url.origin + url.pathname)
  })
  page.on('pageerror', error => report.pageErrors.push(error.message))
  page.on('console', (message) => {
    const text = message.text()
    if (text === 'INFO: Created TensorFlow Lite XNNPACK delegate for CPU.') report.runtimeNotices.push(text)
    else if (message.type() === 'error') report.consoleErrors.push(text)
  })
  return { context, page }
}

const input = page => page.locator('.face-entry input[type=file], .face-file input[type=file]')
const boxes = page => page.locator('.face-box')
const button = (page, name) => page.getByRole('button', { name, exact: true })
const stage = page => page.locator('.face-image')

async function open(page, locale = 'en') {
  const path = `/${locale}/image-tools/face-blur`
  const response = await page.goto(origin + path)
  assert.equal(response?.status(), 200)
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  const copy = faceBlurTools[locale]
  assert.equal(await page.locator('h1').textContent(), copy.content.heading)
  assert.equal(await page.locator('meta[name=description]').getAttribute('content'), copy.seoDescription)
  assert.ok((await page.locator('link[rel=canonical]').getAttribute('href')).endsWith(path))
}

async function result(page, locale = 'en') {
  const patterns = Object.values(faceBlurUi[locale].found).map(value => value.split('{count}').map(part =>
    part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\d+'))
  const text = new RegExp(`^(?:${patterns.join('|')})$`)
  await page.locator('.face-settings-section').first().getByRole('status').filter({ hasText: text }).waitFor({ timeout: 50_000 })
  return await boxes(page).count()
}

async function upload(page, file) {
  await input(page).setInputFiles(file)
  await stage(page).waitFor()
}

async function dragFile(page, file) {
  const transfer = await page.evaluateHandle(({ name, mimeType, data }) => {
    const list = new DataTransfer()
    list.items.add(new File([new Uint8Array(data)], name, { type: mimeType }))
    return list
  }, { ...file, buffer: undefined, data: [...file.buffer] })
  try { await page.locator('.face-entry .file-picker').dispatchEvent('drop', { dataTransfer: transfer }) }
  finally { await transfer.dispose() }
}

async function synthetic(page, kind, width = 240, height = 160) {
  const mimeType = kind === 'oriented' ? 'image/jpeg' : 'image/png'
  const base64 = await page.evaluate(async ({ kind, width, height, mimeType, portrait }) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (kind === 'transparent' || kind === 'oriented') {
      for (let x = 20; x < width - 20; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? '#fa1824' : '#30c050'
        ctx.fillRect(x, 20, 4, height - 40)
      }
    }
    if (kind === 'occluded' || kind === 'distant') {
      const image = new Image()
      image.src = `data:image/jpeg;base64,${portrait}`
      await image.decode()
      ctx.fillStyle = '#b1bbce'
      ctx.fillRect(0, 0, width, height)
      if (kind === 'distant') ctx.drawImage(image, 60, 65, 50, 50)
      else {
        ctx.drawImage(image, 0, 0, width, height)
        ctx.fillRect(width * .30, height * .23, width * .22, height * .18)
      }
    }
    return canvas.toDataURL(mimeType, .92).split(',')[1]
  }, { kind, width, height, mimeType, portrait: portrait.buffer.toString('base64') })
  const bytes = Buffer.from(base64, 'base64')
  // EXIF TIFF LE orientation 6, a 90-degree clockwise rotation.
  const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
  const buffer = kind === 'oriented' ? Buffer.concat([bytes.subarray(0, 2), exif, bytes.subarray(2)]) : bytes
  return { name: `${privateName}-${kind}.${kind === 'oriented' ? 'jpg' : 'png'}`, mimeType, buffer }
}

async function draw(page, start, end) {
  await button(page, faceBlurUi.en.add).click()
  const rect = await stage(page).boundingBox()
  assert.ok(rect)
  await page.mouse.move(rect.x + start[0] * rect.width, rect.y + start[1] * rect.height)
  await page.mouse.down()
  await page.mouse.move(rect.x + end[0] * rect.width, rect.y + end[1] * rect.height, { steps: 6 })
  await page.mouse.up()
}

async function exportPixels(page, mimeType) {
  const result = page.waitForEvent('download')
  await button(page, faceBlurUi.en.download).click()
  const download = await result
  assert.match(download.suggestedFilename(), /-face-blurred\.(png|jpg|webp)$/)
  const buffer = await readFile(await download.path())
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[mimeType]
  assert.ok(download.suggestedFilename().endsWith(`.${ext}`))
  await download.saveAs(join(evidence, `${mimeType.split('/')[1]}-${Date.now()}-output.${ext}`))
  return await page.evaluate(async ({ bytes, mimeType }) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: mimeType }))
    const canvas = document.createElement('canvas')
    const { width, height } = bitmap
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data]
    const centerX = Math.floor(width / 2)
    const centerY = Math.floor(height / 2)
    return {
      width, height, outside: pixel(30, 50), origin: pixel(0, 0), inside: pixel(centerX, centerY),
      insideRow: [...ctx.getImageData(centerX - 8, centerY, 16, 1).data],
    }
  }, { bytes: [...buffer], mimeType })
}

try {
  const { page, context } = await newContext()
  await open(page)
  assert.deepEqual(report.requests, [], 'Model and WASM are lazy')
  await dragFile(page, portrait)
  assert.ok(await result(page) >= 1, 'Real MediaPipe result for a frontal portrait')
  assert.ok(report.requests.some(url => url === origin + model))
  assert.ok(report.requests.some(url => url.startsWith(origin + '/wasm/mediapipe/') && url.endsWith('.wasm')))
  const initialRequests = report.requests.length
  await button(page, faceBlurUi.en.detectAgain).click()
  assert.ok(await result(page) >= 1)
  assert.equal(report.requests.length, initialRequests, 'Rerun reuses the current detector')
  await upload(page, group)
  const groupCount = await result(page)
  assert.ok(groupCount >= 2, 'Real MediaPipe result on the group photo')
  await boxes(page).first().click()
  assert.equal(await boxes(page).first().getAttribute('aria-pressed'), 'false')
  await button(page, faceBlurUi.en.deselectAll).click()
  assert.equal(await page.locator('.face-box[aria-pressed=true]').count(), 0)
  await button(page, faceBlurUi.en.selectAll).click()
  assert.equal(await page.locator('.face-box[aria-pressed=true]').count(), groupCount)
  await button(page, faceBlurUi.en.before).click()
  assert.equal(await boxes(page).count(), 0)
  await button(page, faceBlurUi.en.after).click()
  await boxes(page).first().waitFor()
  report.passed.push('Real frontal/group detection, per-face selection, select all, deselect all, before/after, detector reuse')

  for (const [kind, file] of [
    ['profile', profile], ['occluded', await synthetic(page, 'occluded', 512, 512)], ['distant', await synthetic(page, 'distant')],
  ]) {
    await upload(page, file)
    report.detections[kind] = await result(page)
    await draw(page, [.17, .17], [.42, .42])
    assert.equal(await boxes(page).count(), report.detections[kind] + 1)
  }

  const transparent = await synthetic(page, 'transparent')
  await upload(page, transparent)
  assert.equal(await result(page), 0)
  await draw(page, [.25, .25], [.75, .75])
  const area = boxes(page).first()
  const where = await area.boundingBox()
  assert.ok(where)
  await page.mouse.move(where.x + where.width * .35, where.y + where.height * .35)
  await page.mouse.down()
  await page.mouse.move(where.x + where.width * .35 + 20, where.y + where.height * .35, { steps: 5 })
  await page.mouse.up()
  assert.ok((await area.boundingBox()).x > where.x + 12)
  const handle = await page.locator('.face-resize').boundingBox()
  assert.ok(handle)
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(handle.x + handle.width / 2 + 20, handle.y + handle.height / 2 + 12, { steps: 5 })
  await page.mouse.up()
  assert.ok((await area.boundingBox()).width > where.width + 12)
  await draw(page, [.35, .35], [.70, .70])
  await button(page, 'Delete area 2').click()
  assert.equal(await boxes(page).count(), 1)
  await draw(page, [.39, .32], [.80, .76])
  const outsidePixel = [48, 192, 80, 255]
  const originalRow = Array.from({ length: 16 }, (_, offset) => offset % 8 < 4 ? [250, 24, 36, 255] : outsidePixel).flat()
  for (const mode of ['blur', 'pixelate', 'solid']) {
    await page.getByRole('radio', { name: faceBlurUi.en.styles[mode], exact: true }).check()
    if (mode !== 'solid') await page.getByRole('slider').first().press('ArrowRight')
    const png = await exportPixels(page, 'image/png')
    assert.deepEqual([png.width, png.height], [240, 160])
    assert.deepEqual(png.origin, [0, 0, 0, 0])
    assert.deepEqual(png.outside, outsidePixel)
    if (mode === 'solid') {
      assert.deepEqual(png.inside, [0, 0, 0, 255])
      await page.waitForFunction(() => {
        const canvas = document.querySelector('.face-image canvas')
        const context = canvas?.getContext('2d')
        if (!context) return false
        const pixel = context.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data
        return pixel.join(',') === '0,0,0,255'
      })
    }
    else assert.notDeepEqual(png.insideRow, originalRow, `${mode} changes pixels in the selected area`)
  }
  for (const output of ['image/jpeg', 'image/webp']) {
    await page.getByRole('combobox').selectOption(output)
    const pixels = await exportPixels(page, output)
    assert.deepEqual([pixels.width, pixels.height], [240, 160])
    if (output === 'image/jpeg') assert.ok(pixels.origin.slice(0, 3).every(value => value >= 245), 'JPEG white matte')
    else assert.equal(pixels.origin[3], 0, 'WebP preserves alpha')
  }
  await button(page, faceBlurUi.en.reset).click()
  assert.equal(await boxes(page).count(), 0)
  report.passed.push('Manual draw/move/resize/delete, overlap, reset, three effects, exact PNG exterior/alpha, JPEG and WebP export')

  const oriented = await synthetic(page, 'oriented', 128, 80)
  await upload(page, oriented)
  await result(page)
  await draw(page, [.25, .25], [.75, .75])
  await page.getByRole('radio', { name: faceBlurUi.en.styles.solid }).check()
  const rotated = await exportPixels(page, 'image/jpeg')
  assert.deepEqual([rotated.width, rotated.height], [80, 128])
  assert.ok(rotated.inside.slice(0, 3).every(value => value <= 12), 'Mask matches oriented image')
  await upload(page, oriented)
  await result(page)
  const large = await synthetic(page, 'oversize', 4097, 4097)
  for (const [fixture, error] of [
    [large, 'tooLarge'],
    [{ name: `${privateName}-broken.png`, mimeType: 'image/png', buffer: Buffer.from('broken') }, 'invalid'],
    [{ name: `${privateName}-vector.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') }, 'invalid'],
  ]) {
    await input(page).setInputFiles(fixture)
    await page.getByText(faceBlurUi.en.errors[error], { exact: true }).waitFor()
  }
  await upload(page, transparent)
  await result(page)
  await button(page, faceBlurUi.en.remove).click()
  await page.locator('.face-entry .file-picker').waitFor()
  report.passed.push('EXIF rotation, same-file replacement, oversized/corrupt/unsupported inputs, failure recovery and remove')

  for (const { code } of supportedLocales) {
    await open(page, code)
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${code} ${width}: entry overflow`)
      const entry = await page.locator('.face-entry').boundingBox()
      assert.ok(entry.width <= 961 && Math.abs(entry.x + entry.width / 2 - width / 2) <= 2, `${code} ${width}: entry centering`)
    }
    await upload(page, transparent)
    await result(page, code)
    await button(page, faceBlurUi[code].add).click()
    await stage(page).press('Enter')
    await boxes(page).first().waitFor()
    const relative = await area.evaluate(node => node.parentElement.getAttribute('style'))
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      assert.equal(await area.evaluate(node => node.parentElement.getAttribute('style')), relative)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${code} ${width}: editor overflow`)
      await page.screenshot({ path: join(evidence, `${code}-${width}.png`), fullPage: true })
      report.layouts.push({ locale: code, width })
    }
  }
  await context.close()

  const race = await newContext()
  let releaseModel
  const gate = new Promise(resolve => { releaseModel = resolve })
  let modelStarted
  const intercept = new Promise(resolve => { modelStarted = resolve })
  await race.context.route(`**${model}`, async (route) => { modelStarted(); await gate; await route.continue() })
  await open(race.page)
  await upload(race.page, portrait)
  await intercept
  await upload(race.page, transparent)
  releaseModel()
  assert.equal(await result(race.page), 0, 'A previous photo cannot add stale boxes to its replacement')
  await race.context.close()

  const failure = await newContext()
  await failure.context.route(`**${model}`, route => route.fulfill({ status: 503, body: '' }))
  await open(failure.page)
  await upload(failure.page, portrait)
  await failure.page.getByText(faceBlurUi.en.errors.model, { exact: true }).waitFor({ timeout: 50_000 })
  await draw(failure.page, [.25, .25], [.75, .75])
  await exportPixels(failure.page, 'image/jpeg')
  await failure.context.unroute(`**${model}`)
  await button(failure.page, faceBlurUi.en.detectAgain).click()
  assert.ok(await result(failure.page) >= 2, 'Retry detects the face and preserves the manual box')
  await failure.context.close()
  report.passed.push('Five localized routes and 20 editor layouts, stale result protection, model load failure, manual fallback and retry')
  assert.deepEqual(unexpected, [], 'File names and data stay local, and runtime requests stay same-origin')
  assert.deepEqual(report.pageErrors, [], 'No unhandled errors')
  assert.ok(report.consoleErrors.every(text => /503/.test(text)), 'Only the deliberately injected model response may log a console error')
}
finally {
  await browser.close()
  report.unexpectedRequests = unexpected
  await writeFile(join(evidence, 'report.json'), `${JSON.stringify(report, null, 2)}\n`)
}
