import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { encode, decode } from 'fast-png'
import { inspectPng } from '../png/inspect.ts'
import { exceedsPixelBudget, normalDefaults, sheetDimensions, spriteDownloadName } from './settings.ts'

const assetDir = new URL('../../../public/wasm/sprite-normals/d14b067/', import.meta.url)
const { default: init, generate_normal_map: generate } = await import(new URL('spritefusion_sprite_normals.js', assetDir).href)
await init({ module_or_path: await readFile(new URL('spritefusion_sprite_normals_bg.wasm', assetDir)) })

function png(width: number, height: number, fill: (x: number, y: number) => number[]) {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set(fill(x, y), (y * width + x) * 4)
  }
  return encode({ width, height, data, depth: 8, channels: 4 })
}

function run(bytes: Uint8Array, options = {}) {
  const result = generate(bytes, JSON.stringify(options))
  try {
    return { normal: decode(result.normal_png), color: decode(result.color_png), metadata: JSON.parse(result.metadata) }
  }
  finally {
    result.free()
  }
}

const variedPixel = (x: number, y: number) => x < 2 || y < 2 ? [2, 4, 6, 0]
  : [(x * 15 + y * 7) % 255, (y * 29) % 255, 30, x === 2 ? 111 : 255]

test('real wasm preserves dimensions and alpha for 16, 32 and 64 pixel art', () => {
  for (const size of [16, 32, 64]) {
    const sprite = png(size, size, variedPixel)
    const { normal } = run(sprite, normalDefaults)
    const original = decode(sprite)
    assert.equal(normal.width, size)
    assert.equal(normal.height, size)
    assert.equal(normal.channels, 4)
    for (let i = 3; i < normal.data.length; i += 4) assert.equal(normal.data[i], original.data[i])
  }
})

test('defaults match upstream and every relief slider changes a detailed output', () => {
  const sprite = png(32, 32, variedPixel)
  const defaults = run(sprite).normal.data
  assert.deepEqual(run(sprite, normalDefaults).normal.data, defaults)
  for (const settings of [{ strength: 0 }, { detail: 0 }, { smoothing: 4 }, { volume: 0 }]) {
    assert.notDeepEqual(run(sprite, { ...normalDefaults, ...settings }).normal.data, defaults)
  }
})

test('DirectX flips only Y within byte rounding, with a non-flat Y component', () => {
  const sprite = png(16, 16, variedPixel)
  const openGl = run(sprite).normal.data
  const directX = run(sprite, { directx: true }).normal.data
  let slopeCount = 0
  for (let i = 0; i < openGl.length; i += 4) {
    assert.equal(openGl[i], directX[i])
    assert.equal(openGl[i + 2], directX[i + 2])
    assert.equal(openGl[i + 3], directX[i + 3])
    const y = openGl[i + 1]!
    if (Math.abs(y - 128) > 1) slopeCount++
    assert.ok(Math.abs(y + directX[i + 1]! - 255) <= 1)
  }
  assert.ok(slopeCount > 0)
})

test('sheet frames match individually processed tiles and keep their original atlas order', () => {
  const frameWidth = 16
  const frameHeight = 12
  const width = frameWidth * 2
  // Opaque, touching neighbors with different relief reveal cross-cell bleed.
  const left = (x: number, y: number) => [x * 7, y * 8, 55, 255]
  const right = (x: number, y: number) => [(frameWidth - x) * 15, (frameHeight - y) * 17, 15, 255]
  const sheet = png(width, frameHeight, (x, y) => x < frameWidth ? left(x, y) : right(x - frameWidth, y))
  const mapped = run(sheet, { frame_width: frameWidth, frame_height: frameHeight })
  const first = run(png(frameWidth, frameHeight, left)).normal.data
  const second = run(png(frameWidth, frameHeight, right)).normal.data
  for (let y = 0; y < frameHeight; y++) {
    assert.deepEqual(mapped.normal.data.slice(y * width * 4, (y * width + frameWidth) * 4), first.slice(y * frameWidth * 4, (y + 1) * frameWidth * 4))
    assert.deepEqual(mapped.normal.data.slice((y * width + frameWidth) * 4, (y + 1) * width * 4), second.slice(y * frameWidth * 4, (y + 1) * frameWidth * 4))
  }
  assert.deepEqual(mapped.color.data, decode(sheet).data)
  assert.deepEqual(mapped.metadata, {
    width,
    height: frameHeight,
    animation: {
      frame_width: frameWidth, frame_height: frameHeight, columns: 2,
      frame_count: 2, delays_ms: [[100, 1], [100, 1]],
    },
  })
  assert.throws(() => run(sheet, { frame_width: 7, frame_height: frameHeight }), /exact multiples/)
})

test('WASM handles solid and fully transparent sprites and rejects corrupt data', () => {
  const solid = png(16, 16, () => [16, 64, 120, 255])
  assert.equal(run(solid).normal.data[3], 255)
  const transparent = png(16, 16, () => [14, 99, 53, 0])
  const { normal } = run(transparent)
  for (let i = 0; i < normal.data.length; i += 4) {
    assert.deepEqual([...normal.data.slice(i, i + 4)], [128, 128, 255, 0])
  }
  assert.throws(() => inspectPng(solid.slice(0, 36)), /chunk/)
  assert.throws(() => run(solid.slice(0, 36)), /image decode/)
})

test('large transparent PNGs keep native dimensions and the engine rejects a padded overflow', () => {
  const square = (size: number) => encode({ width: size, height: size, data: new Uint8Array(size * size * 4), depth: 8, channels: 4 })
  const { normal } = run(square(1536))
  assert.equal(normal.width, 1536)
  assert.equal(normal.height, 1536)
  assert.equal(normal.data.at(-1), 0)
  assert.throws(() => run(square(2035)), /pixel processing limit/)
})

test('v0.1 validates grid, padded limits and filename safely', () => {
  assert.deepEqual(sheetDimensions({ width: 128, height: 64 }, '32', '64'), { frame_width: 32, frame_height: 64 })
  for (const width of ['', '31', '0', '-2', '16.5']) assert.equal(sheetDimensions({ width: 128, height: 64 }, width, '32'), null)
  assert.equal(exceedsPixelBudget({ width: 2034, height: 2034 }, 0.6), false)
  assert.equal(exceedsPixelBudget({ width: 2035, height: 2035 }, 0.6), true)
  assert.equal(exceedsPixelBudget({ width: 2000, height: 2000 }, 8), true)
  assert.equal(spriteDownloadName('player 1.PNG', 'normal.png'), 'player 1_normal.png')
  assert.equal(spriteDownloadName('bad/name:?.PNG', 'frames.json'), 'bad_name___frames.json')
  assert.equal(spriteDownloadName('.png', 'color.png'), 'sprite_color.png')
})
