import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { validateCompressionImage } from '../image-compression/image'
import {
  blurRadius,
  canRedo,
  canUndo,
  commitRegions,
  containBounds,
  dragToNormalized,
  editorBounds,
  effectPixels,
  emptyHistory,
  hitTestRegion,
  initialEditorZoom,
  normalizedToSourcePixels,
  pixelBlockSize,
  pointerToNormalized,
  redactedFilename,
  redoRegions,
  sourcePixelsToNormalized,
  undoRegions,
} from './geometry'
import { toRedactionError } from './messages'
import { applyRedactionsToPixels, blurRgba } from './pixels'
import type { RedactionRegion } from './types'
import { OUTPUT_QUALITY, SOLID_COLOR, SOLID_RGBA } from './types'

function region(id: string, overrides: Partial<RedactionRegion> = {}): RedactionRegion {
  return { id, type: 'solid', x: 0.1, y: 0.1, width: 0.2, height: 0.2, ...overrides }
}

function pixels(width: number, height: number, fill: (x: number, y: number) => [number, number, number, number]): Uint8ClampedArray {
  const output = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue, alpha] = fill(x, y)
      const index = (y * width + x) * 4
      output[index] = red
      output[index + 1] = green
      output[index + 2] = blue
      output[index + 3] = alpha
    }
  }
  return output
}

function colorAt(bitmap: Uint8ClampedArray, width: number, x: number, y: number): number[] {
  const index = (y * width + x) * 4
  return [bitmap[index]!, bitmap[index + 1]!, bitmap[index + 2]!, bitmap[index + 3]!]
}

test('contain centers a landscape image in a portrait stage and a portrait image in a wide stage', () => {
  const landscape = containBounds(300, 600, 1600, 900)
  assert.equal(landscape.x, 0)
  assert.ok(Math.abs(landscape.width - 300) < 1e-9)
  assert.ok(landscape.y > 0)
  assert.ok(Math.abs(landscape.y * 2 + landscape.height - 600) < 1e-9)

  const portrait = containBounds(800, 400, 900, 1600)
  assert.equal(portrait.y, 0)
  assert.ok(Math.abs(portrait.height - 400) < 1e-9)
  assert.ok(Math.abs(portrait.x - 287.5) < 1e-9)

  const square = containBounds(400, 400, 500, 500)
  assert.deepEqual(square, { x: 0, y: 0, width: 400, height: 400 })
})

test('pointer conversion ignores letterbox and maps the image content', () => {
  const wide = containBounds(200, 100, 100, 100)
  assert.equal(pointerToNormalized(10, 50, wide), null)
  assert.deepEqual(pointerToNormalized(50, 0, wide), { x: 0, y: 0 })
  assert.deepEqual(pointerToNormalized(100, 50, wide), { x: 0.5, y: 0.5 })

  const tall = containBounds(100, 200, 200, 100)
  assert.equal(pointerToNormalized(50, 10, tall), null)
  assert.deepEqual(pointerToNormalized(0, 75, tall), { x: 0, y: 0 })
  assert.deepEqual(pointerToNormalized(100, 100, tall), { x: 1, y: 0.5 })
  assert.deepEqual(pointerToNormalized(100, 125, tall), { x: 1, y: 1 })
})

test('long screenshots start at actual size and scrolled drags retain source coordinates', () => {
  assert.equal(initialEditorZoom(720, 440, 64, 20000), 1)
  assert.equal(initialEditorZoom(335, 240, 64, 20000), 1)
  assert.equal(initialEditorZoom(720, 440, 20000, 64), 1)
  assert.equal(initialEditorZoom(720, 440, 1280, 800), null)
  const bounds = editorBounds(720, 440, 64, 20000, 1)
  assert.equal(bounds.width, 64)
  assert.equal(bounds.height, 20000)
  assert.ok(bounds.x > 0)
  const scrollY = 12340
  const drag = dragToNormalized(bounds.x + 16, scrollY + 20, bounds.x + 48, scrollY + 60, bounds)
  assert.ok(drag)
  const source = normalizedToSourcePixels(drag, 64, 20000)!
  assert.equal(source.x, 16)
  assert.equal(source.width, 32)
  assert.equal(source.y, 12360)
  assert.equal(source.height, 40)
  const zoomed = editorBounds(335, 240, 64, 20000, 2)
  assert.equal(pointerToNormalized(zoomed.x + 32, 24720, zoomed)?.x, drag.x)
  assert.equal(pointerToNormalized(zoomed.x + 32, 24720, zoomed)?.y, drag.y)
})

test('coordinate input supports one-pixel regions and rejects out-of-image or fractional boxes', () => {
  assert.deepEqual(sourcePixelsToNormalized({ x: 0, y: 19999, width: 64, height: 1 }, 64, 20000), { x: 0, y: 19999 / 20000, width: 1, height: 1 / 20000 })
  const box = sourcePixelsToNormalized({ x: 160, y: 240, width: 320, height: 80 }, 1280, 800)!
  assert.deepEqual(normalizedToSourcePixels(box, 1280, 800), { x: 160, y: 240, width: 320, height: 80 })
  for (const rect of [
    { x: -1, y: 0, width: 10, height: 10 },
    { x: 50, y: 0, width: 15, height: 1 },
    { x: 0, y: 20000, width: 1, height: 1 },
    { x: 0, y: 0, width: 0, height: 1 },
    { x: 0.5, y: 0, width: 1, height: 1 },
    { x: Number.NaN, y: 0, width: 1, height: 1 },
  ]) assert.equal(sourcePixelsToNormalized(rect, 64, 20000), null)
})

test('source-pixel coordinate input round-trips without floating-point expansion', () => {
  for (const [width, height, rect] of [
    [64, 20000, { x: 2, y: 16000, width: 40, height: 40 }],
    [64, 20000, { x: 0, y: 19999, width: 64, height: 1 }],
    [800, 1280, { x: 7, y: 1000, width: 113, height: 43 }],
    [4096, 4096, { x: 3000, y: 2000, width: 1, height: 1 }],
  ] as const) {
    const normalized = sourcePixelsToNormalized(rect, width, height)!
    assert.deepEqual(normalizedToSourcePixels(normalized, width, height), rect)
  }
})

test('drags clamp into the image and ignore rectangles under 8 CSS pixels', () => {
  const bounds = containBounds(200, 100, 100, 100)
  const committed = dragToNormalized(60, 20, 10, 40, bounds)
  assert.ok(committed)
  assert.equal(committed.x, 0)
  assert.ok(Math.abs(committed.width - 0.1) < 1e-9)
  assert.ok(committed.height > 0)
  assert.equal(dragToNormalized(60, 20, 66, 40, bounds), null)
  assert.equal(dragToNormalized(60, 20, 90, 20, bounds), null)
  assert.equal(dragToNormalized(10, 20, 40, 40, bounds), null)
  const reversed = dragToNormalized(140, 80, 70, 30, bounds)
  assert.ok(reversed)
  assert.ok(reversed.x < 0.9)
  assert.ok(reversed.width > 0 && reversed.height > 0)
})

test('normalized regions expand partial source pixels and stay inside the bitmap', () => {
  assert.deepEqual(normalizedToSourcePixels({ x: 0.05, y: 0.05, width: 0.1, height: 0.1 }, 10, 10), { x: 0, y: 0, width: 2, height: 2 })
  assert.deepEqual(normalizedToSourcePixels({ x: -0.5, y: 0.2, width: 2, height: 0.3 }, 100, 50), { x: 0, y: 10, width: 100, height: 15 })
  assert.equal(normalizedToSourcePixels({ x: 1.2, y: 1.2, width: 0.2, height: 0.2 }, 80, 40), null)
  assert.equal(normalizedToSourcePixels({ x: Number.NaN, y: 0, width: 1, height: 1 }, 10, 10), null)
})

test('hit testing walks from the newest region and includes the far edge', () => {
  const regions = [
    region('early', { x: 0, y: 0, width: 0.5, height: 1 }),
    region('late', { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }),
  ]
  assert.equal(hitTestRegion(regions, 0.3, 0.3), 'late')
  assert.equal(hitTestRegion(regions, 0.1, 0.1), 'early')
  assert.equal(hitTestRegion(regions, 0.5, 0.1), 'early')
  assert.equal(hitTestRegion(regions, 0.9, 0.9), null)
})

test('history records create, delete, clear, undo, and redo, and a new edit drops the redo stack', () => {
  let history = emptyHistory()
  assert.equal(canUndo(history), false)
  assert.equal(undoRegions(history), history)
  history = commitRegions(history, [region('a')])
  history = commitRegions(history, [region('a'), region('b')])
  history = undoRegions(history)
  assert.equal(canRedo(history), true)
  assert.deepEqual(history.present.map(item => item.id), ['a'])
  history = commitRegions(history, [region('c')])
  assert.equal(canRedo(history), false)
  assert.deepEqual(history.present.map(item => item.id), ['c'])
  history = commitRegions(history, [])
  assert.equal(history.present.length, 0)
  history = undoRegions(history)
  assert.deepEqual(history.present.map(item => item.id), ['c'])
  history = redoRegions(history)
  assert.equal(history.present.length, 0)
  const saved = history.present
  history = undoRegions(history)
  saved.push(region('mutated'))
  assert.equal(history.present.some(item => item.id === 'mutated'), false)
})

test('output names keep the source format and strip an unsafe path', () => {
  assert.equal(redactedFilename('screenshot.png', 'image/png'), 'screenshot-redacted.png')
  assert.equal(redactedFilename('photo.jpg', 'image/jpeg'), 'photo-redacted.jpg')
  assert.equal(redactedFilename('capture.webp', 'image/webp'), 'capture-redacted.webp')
  assert.equal(redactedFilename('a/b:c.png', 'image/png'), 'a_b_c-redacted.png')
  assert.equal(redactedFilename('..hidden.png', 'image/png'), 'hidden-redacted.png')
  assert.equal(redactedFilename('.', 'image/jpeg'), 'image-redacted.jpg')
})

test('pixel blocks and blur grow with the source image and scale into the preview', () => {
  assert.equal(SOLID_COLOR, '#111318')
  assert.deepEqual(SOLID_RGBA, [0x11, 0x13, 0x18, 0xff])
  assert.equal(OUTPUT_QUALITY, 0.92)
  assert.ok(pixelBlockSize(4000, 3000) > 16)
  assert.ok(blurRadius(4000, 3000) > 16)
  const previewBlock = effectPixels(4000, 800, pixelBlockSize(4000, 3000))
  assert.ok(previewBlock >= 8)
  assert.ok(previewBlock < pixelBlockSize(4000, 3000))
})

test('solid covers its rectangle opaquely and leaves surrounding pixels untouched', () => {
  const source = pixels(8, 4, (x, y) => [x * 10, y * 20, 30, 255])
  const original = source.slice()
  const output = applyRedactionsToPixels(source, 8, 4, [region('cover', { type: 'solid', x: 0.25, y: 0, width: 0.5, height: 1 })])
  assert.deepEqual(source, original)
  for (let x = 0; x < 8; x += 1) {
    for (let y = 0; y < 4; y += 1) {
      const actual = colorAt(output, 8, x, y)
      if (x >= 2 && x < 6) assert.deepEqual(actual, [0x11, 0x13, 0x18, 255])
      else assert.deepEqual(actual, colorAt(original, 8, x, y))
    }
  }
})

test('pixelate changes only the region and blur does not punch a transparent edge', () => {
  const source = pixels(8, 4, (x, y) => [(x + y) % 2 === 0 ? 0 : 255, 0, 0, 255])
  const pixelated = applyRedactionsToPixels(source, 8, 4, [region('pixels', { type: 'pixelate', x: 0, y: 0, width: 0.5, height: 1 })])
  assert.deepEqual(colorAt(pixelated, 8, 0, 0), colorAt(pixelated, 8, 1, 0))
  assert.notDeepEqual(colorAt(pixelated, 8, 0, 0), colorAt(source, 8, 0, 0))
  assert.deepEqual(colorAt(pixelated, 8, 4, 0), colorAt(source, 8, 4, 0))
  assert.equal(colorAt(pixelated, 8, 0, 0)[3], 255)

  const solid = pixels(6, 4, () => [17, 19, 24, 255])
  assert.deepEqual(blurRgba(solid, 6, 4, 3), solid)
  const row = pixels(5, 1, x => x === 2 ? [255, 0, 0, 255] : [0, 0, 0, 255])
  const blurred = blurRgba(row, 5, 1, 1)
  assert.ok(blurred[8]! < 255)
  assert.ok(blurred[4]! > 0)
  assert.ok(blurred[12]! > 0)
  assert.equal(blurred[3], 255)

  const overlapped = applyRedactionsToPixels(source, 8, 4, [
    region('pixels', { type: 'pixelate', x: 0, y: 0, width: 1, height: 1 }),
    region('cover', { type: 'solid', x: 0, y: 0, width: 0.5, height: 1 }),
  ])
  assert.deepEqual(colorAt(overlapped, 8, 0, 0), [0x11, 0x13, 0x18, 255])
  assert.notDeepEqual(colorAt(overlapped, 8, 6, 0), colorAt(source, 8, 6, 0))
})

test('format validation rejects animated images and files whose bytes do not match the MIME type', async () => {
  const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], 'photo.jpg', { type: 'image/jpeg' })
  assert.equal(await validateCompressionImage(jpeg), 'image/jpeg')
  await assert.rejects(async () => {
    try {
      await validateCompressionImage(new File([new Uint8Array([1, 2, 3, 4])], 'photo.jpg', { type: 'image/jpeg' }))
    }
    catch (cause) {
      throw toRedactionError(cause)
    }
  }, (cause: unknown) => cause instanceof Error && cause.message === 'Unsupported image format.')

  const flags = new Uint8Array(10)
  flags[0] = 0x02
  const chunk = Buffer.alloc(8 + flags.length)
  chunk.write('VP8X')
  chunk.writeUInt32LE(flags.length, 4)
  chunk.set(flags, 8)
  const riff = Buffer.alloc(12)
  riff.write('RIFF')
  riff.writeUInt32LE(chunk.length + 4, 4)
  riff.write('WEBP', 8)
  const animated = new File([riff, chunk], 'anim.webp', { type: 'image/webp' })
  await assert.rejects(validateCompressionImage(animated), (cause: unknown) => {
    return toRedactionError(cause).message === 'Animated images aren’t supported yet.'
  })
})

test('redaction sources re-encode pixels and do not upload or persist the image', async () => {
  const sources = await Promise.all([
    'types.ts',
    'geometry.ts',
    'pixels.ts',
    'render.ts',
    'messages.ts',
    'processor.ts',
    'screenshot-redactor.worker.ts',
    '../../pages/privacy-tools/screenshot-redactor.vue',
    '../../components/privacy/ScreenshotRedactorCanvas.vue',
  ].map(path => readFile(new URL(path, import.meta.url), 'utf8')))
  const page = sources[7]!
  const canvas = sources[8]!
  const processing = sources.slice(0, 7).join('\n')
  for (const source of sources) {
    assert.equal(/\blocalStorage\b|\bindexedDB\b|\bFormData\b|\bfetch\(/.test(source), false)
    assert.equal(/from ['"]exifr['"]|import\(['"]exifr['"]\)/.test(source), false)
  }
  assert.equal(/TransformToolLayout|EditorToolLayout|fabric|konva|pixi/i.test(page + canvas), false)
  assert.match(page, /ImagePreviewer/)
  assert.match(page, /Drop your screenshot here/)
  assert.match(page, /For sensitive information, Solid provides the strongest redaction\./)
  assert.match(page, /Metadata removed on export\./)
  assert.match(canvas, /pointerToNormalized/)
  assert.match(canvas, /setPointerCapture/)
  assert.match(canvas, /touch-action:\s*none/)
  assert.match(processing, /convertToBlob|toBlob/)
  assert.match(processing, /imageOrientation:\s*'from-image'/)
  assert.equal(/copyMetadata|exif\.|piexif/.test(processing), false)
})
