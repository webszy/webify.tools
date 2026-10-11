import assert from 'node:assert/strict'
import test from 'node:test'
import { applyRedactionsToPixels } from './pixels'
import { paintRedactedImage, redactionPreviewTile } from './render'
import type { RedactionRegion } from './types'

/** Small in-memory canvas implementing only the pixel I/O used by the painter. */
function canvas(width: number, height: number) {
  const pixels = new Uint8ClampedArray(width * height * 4)
  const reads: number[][] = []
  const context = {
    clearRect() { pixels.fill(0) },
    drawImage(source: { width: number, height: number, pixels: Uint8ClampedArray }, dx: number, dy: number, dw: number, dh: number) {
      assert.equal(dw, source.width)
      assert.equal(dh, source.height)
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const sx = x - dx
          const sy = y - dy
          if (sx < 0 || sy < 0 || sx >= source.width || sy >= source.height) continue
          const start = (sy * source.width + sx) * 4
          pixels.set(source.pixels.subarray(start, start + 4), (y * width + x) * 4)
        }
      }
    },
    getImageData(x: number, y: number, w: number, h: number) {
      reads.push([x, y, w, h])
      const data = new Uint8ClampedArray(w * h * 4)
      for (let j = 0; j < h; j += 1) {
        for (let i = 0; i < w; i += 1) {
          const px = x + i
          const py = y + j
          if (px < 0 || py < 0 || px >= width || py >= height) continue
          const start = (py * width + px) * 4
          data.set(pixels.subarray(start, start + 4), (j * w + i) * 4)
        }
      }
      return { data, width: w, height: h }
    },
    putImageData(image: { data: Uint8ClampedArray, width: number, height: number }, x: number, y: number) {
      for (let j = 0; j < image.height; j += 1) {
        for (let i = 0; i < image.width; i += 1) {
          const px = x + i
          const py = y + j
          if (px < 0 || py < 0 || px >= width || py >= height) continue
          const start = (j * image.width + i) * 4
          pixels.set(image.data.subarray(start, start + 4), (py * width + px) * 4)
        }
      }
    },
  }
  return { context: context as unknown as CanvasRenderingContext2D, pixels, reads }
}

function source(width: number, height: number) {
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) pixels.set([x % 256, y % 256, (x + y) % 256, 255], (y * width + x) * 4)
  }
  return { width, height, pixels }
}

function installImageData(t: { after: (callback: () => void) => void }) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'ImageData')
  Object.defineProperty(globalThis, 'ImageData', { configurable: true, value: class {
    constructor(public data: Uint8ClampedArray, public width: number, public height: number) {}
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'ImageData', original)
    else Reflect.deleteProperty(globalThis, 'ImageData')
  })
}

test('a long-image preview only reads the visible patch and preserves the export coordinates', (t) => {
  installImageData(t)
  const image = source(64, 20000)
  const view = canvas(100, 80)
  const regions: RedactionRegion[] = [
    { id: 'visible', type: 'solid', x: 0.25, y: 0.5, width: 0.5, height: 0.002 },
    { id: 'offscreen', type: 'solid', x: 0, y: 0, width: 1, height: 0.2 },
  ]
  paintRedactedImage(view.context, image as unknown as CanvasImageSource, 64, 20000, regions, 64, 20000, undefined, { x: -18, y: 9990, width: 100, height: 80 })
  assert.deepEqual(view.reads, [[34, 10, 32, 40]])
  assert.deepEqual([...view.pixels.subarray((20 * 100 + 40) * 4, (20 * 100 + 40) * 4 + 4)], [17, 19, 24, 255])
  assert.deepEqual([...view.pixels.subarray((20 * 100 + 20) * 4, (20 * 100 + 20) * 4 + 4)], [2, 10010 % 256, 10012 % 256, 255])
  assert.equal(view.pixels[3], 0)
})

for (const mode of ['solid', 'pixelate', 'blur'] as const) {
  test(`${mode} remains aligned with full-image rendering inside a scrolled preview tile`, (t) => {
    installImageData(t)
    const image = source(128, 400)
    const regions: RedactionRegion[] = [{ id: 'box', type: mode, x: 0, y: 0, width: 1, height: 1 }]
    const full = applyRedactionsToPixels(image.pixels, 128, 400, regions)
    const padding = 24
    const view = canvas(32 + padding * 2, 48 + padding * 2)
    paintRedactedImage(view.context, image as unknown as CanvasImageSource, 128, 400, regions, 128, 400, undefined, { x: 37 - padding, y: 133 - padding, width: 32 + padding * 2, height: 48 + padding * 2 })
    for (let y = 0; y < 48; y += 1) {
      const actual = view.pixels.subarray(((y + padding) * 80 + padding) * 4, ((y + padding) * 80 + padding + 32) * 4)
      const expected = full.subarray(((y + 133) * 128 + 37) * 4, ((y + 133) * 128 + 69) * 4)
      assert.deepEqual(actual, expected)
    }
    assert.ok(view.reads.every(([, , w, h]) => w! <= 88 && h! <= 104))
  })
}

test('overlapping effects retain their order at scrolled tile edges', (t) => {
  installImageData(t)
  const image = source(128, 400)
  const regions: RedactionRegion[] = ['blur', 'pixelate', 'blur'].map((type, index) => ({
    id: `effect-${index}`, type: type as RedactionRegion['type'], x: 0, y: 0, width: 1, height: 1,
  }))
  const full = applyRedactionsToPixels(image.pixels, 128, 400, regions)
  const tile = redactionPreviewTile(128, 400, regions, 128, 400, { x: 37, y: 133, width: 32, height: 48 })
  const view = canvas(tile.width, tile.height)
  paintRedactedImage(view.context, image as unknown as CanvasImageSource, 128, 400, regions, 128, 400, undefined, tile)
  for (let y = 0; y < 48; y += 1) {
    for (let x = 0; x < 32; x += 1) {
      for (let channel = 0; channel < 4; channel += 1) {
        assert.equal(view.pixels[((y + 133 - tile.y) * tile.width + x + 37 - tile.x) * 4 + channel], full[((y + 133) * 128 + x + 37) * 4 + channel])
      }
    }
  }
})
