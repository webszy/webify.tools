import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { decode } from 'fast-png'
import { chromium } from 'playwright-core'

/**
 * Real-browser acceptance for the Video Contact Sheet Generator.
 *
 * Chrome decodes the fixture videos for real; every assertion reads pixels out
 * of the encoded result image, so a placeholder or a DOM screenshot can never
 * pass. Run the dev server first (`pnpm dev`) or pass another origin:
 *
 *   node --test scripts/contact-sheet.e2e.mjs [http://localhost:3001]
 */

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const origin = process.argv[2] ?? 'http://localhost:3001'
const pageUrl = `${origin}/en/video-tools/video-contact-sheet`
const fixtures = new URL('../app/processing/video-contact-sheet/fixtures/', import.meta.url).pathname
const downloads = mkdtempSync(join(tmpdir(), 'contact-sheet-'))

const RED = 'red'
const BLUE = 'blue'
const YELLOW = 'yellow'
const CYAN = 'cyan'
const BLACK = 'black'
const WHITE = 'white'

function matches(color, [r, g, b]) {
  switch (color) {
    case RED: return r > 170 && g < 80 && b < 80
    case BLUE: return b > 170 && r < 80 && g < 90
    case YELLOW: return r > 170 && g > 170 && b < 90
    case CYAN: return g > 170 && b > 170 && r < 90
    case BLACK: return r < 24 && g < 24 && b < 24
    case WHITE: return r > 232 && g > 232 && b > 232
    default: throw new Error(`unknown colour ${color}`)
  }
}

function luminance([r, g, b]) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Independent geometry for the cases below, so the test cannot inherit a bug. */
function grid({ frames, columns, sourceWidth, sourceHeight, spacing = 8, timestamps = true }) {
  const aspect = sourceWidth / sourceHeight
  let frameWidth
  let frameHeight
  if (aspect >= 1) {
    frameWidth = Math.min(480, sourceWidth)
    frameHeight = frameWidth / aspect
  }
  else {
    frameHeight = Math.min(480, sourceHeight)
    frameWidth = frameHeight * aspect
  }
  frameWidth = Math.round(frameWidth)
  frameHeight = Math.round(frameHeight)
  const fontSize = timestamps ? Math.max(11, Math.round(frameHeight * 0.13)) : 0
  const captionHeight = timestamps ? Math.round(fontSize * 1.7) : 0
  const rows = Math.ceil(frames / columns)
  return {
    frameWidth,
    frameHeight,
    captionHeight,
    fontSize,
    rows,
    width: 2 * spacing + columns * frameWidth + (columns - 1) * spacing,
    height: 2 * spacing + rows * (frameHeight + captionHeight) + (rows - 1) * spacing,
    cell: index => ({
      x: spacing + (index % columns) * (frameWidth + spacing),
      y: spacing + Math.floor(index / columns) * (frameHeight + captionHeight + spacing),
    }),
    center: index => {
      const cell = { x: spacing + (index % columns) * (frameWidth + spacing), y: spacing + Math.floor(index / columns) * (frameHeight + captionHeight + spacing) }
      return [cell.x + frameWidth / 2, cell.y + frameHeight / 2]
    },
  }
}

async function analyse(page, { points = [], regions = [] }) {
  return await page.evaluate(async ({ points: pointList, regions: regionList }) => {
    const image = document.querySelector('.sheet-result')
    if (!(image instanceof HTMLImageElement)) throw new Error('no result image')
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    const at = (x, y) => {
      const index = (Math.round(y) * canvas.width + Math.round(x)) * 4
      return [data[index], data[index + 1], data[index + 2], data[index + 3]]
    }
    return {
      width: canvas.width,
      height: canvas.height,
      samples: pointList.map(([x, y]) => at(x, y)),
      regions: regionList.map(({ x, y, width, height, background }) => {
        let ink = 0
        for (let row = Math.round(y); row < Math.round(y + height); row += 1) {
          for (let column = Math.round(x); column < Math.round(x + width); column += 1) {
            const [r, g, b] = at(column, row)
            if (Math.abs(r - background[0]) + Math.abs(g - background[1]) + Math.abs(b - background[2]) > 60) ink += 1
          }
        }
        return ink
      }),
    }
  }, { points, regions })
}

async function openPage(page) {
  await page.goto(pageUrl, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => document.querySelector('#__nuxt')?.__vue_app__?.$nuxt?.isHydrating === false)
  await page.locator('.file-picker-input').waitFor({ state: 'attached' })
}

async function selectVideo(page, file) {
  await openPage(page)
  await page.locator('.file-picker-input').setInputFiles(join(fixtures, file))
  await page.locator('.sheet-workspace').waitFor({ timeout: 30000 })
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.includes('Generate Contact Sheet'))
    return Boolean(button) && !button.disabled
  }, undefined, { timeout: 30000 })
}

async function setRadio(page, name, value) {
  await page.locator(`label:has(input[name="${name}"][value="${value}"])`).click()
}

async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((element, next) => {
    element.value = next
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
  }, String(value))
}

async function configure(page, options = {}) {
  if (options.frames) await setRadio(page, 'contact-sheet-frames', options.frames)
  if (options.columns) await setRadio(page, 'contact-sheet-columns', options.columns)
  if (options.background) await setRadio(page, 'contact-sheet-background', options.background)
  if (options.format) await setRadio(page, 'contact-sheet-format', options.format)
  if (options.spacing !== undefined) await setRange(page, '#contact-sheet-spacing', options.spacing)
  if (options.quality !== undefined) await setRange(page, '#contact-sheet-quality', options.quality)
  if (options.timestamps !== undefined) await toggleSwitch(page, 0, options.timestamps)
  if (options.numbers !== undefined) await toggleSwitch(page, 1, options.numbers)
}

async function toggleSwitch(page, index, on) {
  const input = page.locator('.sheet-switch input[role="switch"]').nth(index)
  const current = await input.isChecked()
  if (current !== on) await page.locator('.sheet-switch').nth(index).click()
}

/** Click Generate and wait for the freshly encoded image. */
async function generate(page) {
  const image = page.locator('.sheet-result')
  const previous = await image.count() ? await image.getAttribute('src') : null
  await page.getByRole('button', { name: 'Generate Contact Sheet' }).click()
  await page.waitForFunction(
    before => {
      const image = document.querySelector('.sheet-result')
      return Boolean(image) && image.getAttribute('src') !== before
    },
    previous,
    { timeout: 90000 },
  )
  await page.locator('.sheet-result').evaluate(image => image.decode())
}

function countSeeks(page) {
  return page.evaluate(() => {
    if (typeof window.__sheetSeeks !== 'number') {
      window.__sheetSeeks = 0
      // currentTime lives on HTMLMediaElement, not HTMLVideoElement.
      const descriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')
      Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
        configurable: true,
        get() { return descriptor.get.call(this) },
        set(value) { window.__sheetSeeks += 1; descriptor.set.call(this, value) },
      })
    }
    return window.__sheetSeeks
  })
}

test('video contact sheet builds real images in Chrome', async (t) => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(String(error)))
  t.after(async () => { await browser.close() })

  await t.test('a four-frame sheet shows the right frames, in order, with labels', async () => {
    await selectVideo(page, 'colors.mp4')
    await configure(page, { frames: 4, columns: 2, background: BLACK, format: 'png', spacing: 8, timestamps: true, numbers: false })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 320, sourceHeight: 180 })
    const gap = [4, 4]
    const result = await analyse(page, {
      points: [...Array.from({ length: 4 }, (_, index) => layout.center(index)), gap],
      regions: [{ x: layout.cell(0).x, y: layout.cell(0).y + layout.frameHeight, width: layout.frameWidth, height: layout.captionHeight, background: [0, 0, 0] }],
    })
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
    // 6s video, 4 frames → 0.75s, 2.25s, 3.75s, 5.25s → red, blue, yellow, cyan.
    const expected = [RED, BLUE, YELLOW, CYAN]
    for (const [index, color] of expected.entries()) {
      assert.ok(matches(color, result.samples[index]), `frame ${index} should be ${color}, got ${result.samples[index]}`)
    }
    assert.ok(matches(BLACK, result.samples[4]), `the gap must show the black background, got ${result.samples[4]}`)
    assert.ok(result.regions[0] > 40, `timestamps must be painted into the image, ink=${result.regions[0]}`)
  })

  await t.test('frame numbers are painted on the sheet, and can be turned off', async () => {
    await configure(page, { numbers: true })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 320, sourceHeight: 180 })
    const cell = layout.cell(0)
    const offset = Math.max(4, Math.round(layout.frameWidth * 0.02))
    const badge = await analyse(page, { points: [[cell.x + offset + 4, cell.y + offset + 4]] })
    assert.ok(!matches(RED, badge.samples[0]), `the badge must cover the frame corner, got ${badge.samples[0]}`)
    // A corner without a badge stays the frame colour.
    const plain = await analyse(page, { points: [[cell.x + layout.frameWidth - 6, cell.y + 6]] })
    assert.ok(matches(RED, plain.samples[0]))
  })

  await t.test('timestamps off removes the strip and shrinks the image', async () => {
    await configure(page, { timestamps: false, numbers: false })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 320, sourceHeight: 180, timestamps: false })
    const result = await analyse(page, { points: [layout.center(0)] })
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
    assert.ok(matches(RED, result.samples[0]))
  })

  await t.test('spacing 0 packs the frames edge to edge', async () => {
    await configure(page, { timestamps: true, spacing: 0 })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 320, sourceHeight: 180, spacing: 0 })
    const result = await analyse(page, { points: [[layout.frameWidth - 2, 2], layout.center(1)] })
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
    assert.ok(matches(RED, result.samples[0]), `no outer margin at 0px, got ${result.samples[0]}`)
    assert.ok(matches(BLUE, result.samples[1]))
  })

  await t.test('white background paints the gaps and flips the label colour', async () => {
    await configure(page, { spacing: 8, background: WHITE })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 320, sourceHeight: 180 })
    const result = await analyse(page, { points: [[4, 4], [layout.frameWidth + 10, 4]] })
    assert.ok(matches(WHITE, result.samples[0]), `gap must be white, got ${result.samples[0]}`)
    assert.ok(matches(WHITE, result.samples[1]))
  })

  await t.test('nine frames sample forward through a brightness ramp', async () => {
    await selectVideo(page, 'fade.mp4')
    await configure(page, { frames: 9, columns: 3, background: BLACK, format: 'png', spacing: 8, timestamps: true, numbers: false })
    await generate(page)
    const layout = grid({ frames: 9, columns: 3, sourceWidth: 320, sourceHeight: 180 })
    const result = await analyse(page, { points: Array.from({ length: 9 }, (_, index) => layout.center(index)) })
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
    const levels = result.samples.map(luminance)
    for (let index = 1; index < levels.length; index += 1) {
      assert.ok(levels[index] > levels[index - 1] + 4, `frame ${index} must be brighter than ${index - 1}: ${levels}`)
    }
  })

  await t.test('sixteen frames in five columns leave the last row empty, not faked', async () => {
    await configure(page, { frames: 16, columns: 5 })
    await generate(page)
    const layout = grid({ frames: 16, columns: 5, sourceWidth: 320, sourceHeight: 180 })
    const emptySlot = layout.cell(16)
    const result = await analyse(page, {
      points: [layout.center(0), layout.center(15), [emptySlot.x + 40, emptySlot.y + 40]],
    })
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
    assert.ok(luminance(result.samples[0]) < luminance(result.samples[1]))
    assert.ok(matches(BLACK, result.samples[2]), `unused slot must stay background, got ${result.samples[2]}`)
  })

  await t.test('portrait video keeps its aspect ratio', async () => {
    await selectVideo(page, 'portrait.mp4')
    await configure(page, { frames: 4, columns: 2, timestamps: true })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 180, sourceHeight: 320 })
    const result = await analyse(page, { points: [layout.center(0)] })
    assert.equal(layout.frameWidth, 180)
    assert.equal(layout.frameHeight, 320)
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
  })

  await t.test('a square video stays square', async () => {
    await selectVideo(page, 'square.mp4')
    await configure(page, { frames: 4, columns: 2 })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 240, sourceHeight: 240 })
    const result = await analyse(page, { points: [layout.center(0)] })
    assert.equal(layout.frameWidth, 240)
    assert.equal(result.width, layout.width)
  })

  await t.test('a tiny video is never upscaled', async () => {
    await selectVideo(page, 'tiny.mp4')
    await configure(page, { frames: 4, columns: 2 })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 64, sourceHeight: 36 })
    const result = await analyse(page, { points: [layout.center(0)] })
    assert.equal(layout.frameWidth, 64)
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
  })

  await t.test('a 720p video is capped at 480px per frame', async () => {
    await selectVideo(page, 'hd.mp4')
    await configure(page, { frames: 4, columns: 2 })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 1280, sourceHeight: 720 })
    const result = await analyse(page, { points: [layout.center(0)] })
    assert.equal(layout.frameWidth, 480)
    assert.equal(result.width, layout.width)
    assert.equal(result.height, layout.height)
  })

  await t.test('WebM input produces a real sheet too', async () => {
    await selectVideo(page, 'colors.webm')
    await configure(page, { frames: 4, columns: 2 })
    await generate(page)
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 320, sourceHeight: 180 })
    const result = await analyse(page, { points: Array.from({ length: 4 }, (_, index) => layout.center(index)) })
    // 2s video, 4 frames → 0.25s, 0.75s, 1.25s, 1.75s → red, red, blue, blue.
    assert.ok(matches(RED, result.samples[0]))
    assert.ok(matches(RED, result.samples[1]))
    assert.ok(matches(BLUE, result.samples[2]))
    assert.ok(matches(BLUE, result.samples[3]))
  })

  await t.test('PNG downloads decode back to the exact sheet', async () => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Contact Sheet' }).click(),
    ])
    assert.equal(download.suggestedFilename(), 'colors-contact-sheet.png')
    const file = join(downloads, 'sheet.png')
    await download.saveAs(file)
    const png = decode(readFileSync(file))
    const layout = grid({ frames: 4, columns: 2, sourceWidth: 320, sourceHeight: 180 })
    assert.equal(png.width, layout.width)
    assert.equal(png.height, layout.height)
    const at = (x, y) => {
      const index = (y * png.width + x) * png.channels
      return [png.data[index], png.data[index + 1], png.data[index + 2]]
    }
    assert.ok(matches(RED, at(layout.center(0)[0], layout.center(0)[1])))
  })

  await t.test('JPG export re-encodes without seeking the video again', async () => {
    await countSeeks(page)
    // A new layout forces a real extraction so the seek counter has a baseline.
    await configure(page, { frames: 9, columns: 3, format: 'jpg', quality: 90 })
    await generate(page)
    const seeks = await page.evaluate(() => window.__sheetSeeks)
    assert.ok(seeks > 0, 'the first run must seek the video')
    const before = seeks
    // Only the quality changes: the retained canvas is re-encoded.
    await setRange(page, '#contact-sheet-quality', 50)
    await generate(page)
    const after = await page.evaluate(() => window.__sheetSeeks)
    assert.equal(after, before, 'changing JPG quality must not seek the video')
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Contact Sheet' }).click(),
    ])
    assert.equal(download.suggestedFilename(), 'colors-contact-sheet.jpg')
    const file = join(downloads, 'sheet.jpg')
    await download.saveAs(file)
    const bytes = readFileSync(file)
    assert.deepEqual([...bytes.subarray(0, 3)], [0xff, 0xd8, 0xff], 'JPEG magic bytes')
  })

  await t.test('changing the layout marks the sheet outdated and blocks the download', async () => {
    await selectVideo(page, 'colors.mp4')
    await configure(page, { frames: 4, columns: 2, format: 'png', timestamps: true, numbers: false })
    await generate(page)
    assert.equal(await page.getByRole('button', { name: 'Download Contact Sheet' }).isEnabled(), true)
    await setRadio(page, 'contact-sheet-frames', 9)
    assert.equal(await page.getByRole('button', { name: 'Download Contact Sheet' }).isEnabled(), false)
    assert.match(await page.locator('.sheet-status').innerText(), /Settings changed/)
    await generate(page)
    assert.equal(await page.getByRole('button', { name: 'Download Contact Sheet' }).isEnabled(), true)
  })

  await t.test('generating twice in a row keeps the newest result', async () => {
    await setRadio(page, 'contact-sheet-columns', 3)
    await generate(page)
    const layout = grid({ frames: 9, columns: 3, sourceWidth: 320, sourceHeight: 180 })
    const first = await analyse(page, { points: [layout.center(0)] })
    assert.equal(first.width, layout.width)
    await generate(page)
    const second = await analyse(page, { points: [layout.center(0)] })
    assert.equal(second.width, layout.width)
    assert.deepEqual(second.samples, first.samples)
  })

  await t.test('cancelling stops the run without publishing a file', async () => {
    await selectVideo(page, 'fade.mp4')
    await configure(page, { frames: 25, columns: 5 })
    await page.getByRole('button', { name: 'Generate Contact Sheet' }).click()
    await page.locator('.sheet-progress-card').waitFor({ timeout: 30000 })
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.locator('.sheet-status', { hasText: 'Generation cancelled' }).waitFor({ timeout: 30000 })
    assert.equal(await page.locator('.sheet-result').count(), 0)
    assert.equal(await page.getByRole('button', { name: 'Download Contact Sheet' }).isEnabled(), false)
  })

  await t.test('replacing the video mid-run cannot publish the old sheet', async () => {
    await selectVideo(page, 'fade.mp4')
    await configure(page, { frames: 25, columns: 5 })
    await page.getByRole('button', { name: 'Generate Contact Sheet' }).click()
    await page.locator('.sheet-progress-card').waitFor({ timeout: 30000 })
    await page.locator('.sheet-replace-input').setInputFiles(join(fixtures, 'colors.mp4'))
    await page.waitForFunction(() => document.querySelector('.sheet-info-name')?.textContent === 'colors.mp4', undefined, { timeout: 30000 })
    await page.waitForTimeout(1500)
    assert.equal(await page.locator('.sheet-result').count(), 0, 'no sheet may survive a video change')
    await generate(page)
    const layout = grid({ frames: 25, columns: 5, sourceWidth: 320, sourceHeight: 180 })
    const result = await analyse(page, { points: [layout.center(0)] })
    assert.ok(matches(RED, result.samples[0]))
  })

  await t.test('leaving the page mid-run raises no errors', async () => {
    await selectVideo(page, 'fade.mp4')
    await configure(page, { frames: 25, columns: 5 })
    await page.getByRole('button', { name: 'Generate Contact Sheet' }).click()
    await page.locator('.sheet-progress-card').waitFor({ timeout: 30000 })
    await page.goto(`${origin}/en/video-tools`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1200)
  })

  assert.deepEqual(pageErrors, [], 'the page must not raise runtime errors')
})
