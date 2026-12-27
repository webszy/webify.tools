import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crc32, deflateSync } from 'node:zlib'
import { encode } from 'fast-png'
import { spriteNormalMapGeneratorDefinition as recipe } from '../../app/agent/tools/sprite-normal-map-generator.ts'
import { boundedRgbaDecode } from './alpha-icon.mjs'
import { checkFrameGrid, spriteRequest } from './sprite.mjs'

const size = { width: 32, height: 16 }
const request = { members: ['normal'] }

test('sprite parameters require exact ticks, padded pixel limits and an authorized member set', () => {
  assert.deepEqual(spriteRequest(recipe, size, request), {
    strength: 1.5, detail: 6, smoothing: 0.6, volume: 1.15, directx: false, sheet: false, ...request,
  })
  for (const key of ['strength', 'detail', 'volume', 'smoothing']) {
    for (const value of [-0.05, 0.61, 1.555, 1.5000000000000002, 8.05, null, '2', NaN, Infinity]) {
      assert.throws(() => spriteRequest(recipe, size, { ...request, [key]: value }), /parameter_mismatch/)
    }
    for (const value of [recipe.parameters[key].min, 1.15, 8]) {
      assert.equal(spriteRequest(recipe, size, { ...request, [key]: value })[key], value)
    }
  }
  for (const bad of [
    { directx: 1 }, { directx: null }, { sheet: 'true' }, { sheet: undefined }, { smoothing: 0.55 }, { x: 3 }, { frameWidth: 16 },
    { sheet: true, frameWidth: 16 }, { sheet: true, frameWidth: 7, frameHeight: 8 }, { sheet: true, frameWidth: 1.5, frameHeight: 8 },
    { members: [] }, { members: ['normal', 'normal'] }, { members: ['color'] }, { members: ['frames'] }, { members: ['other'] },
  ]) assert.throws(() => spriteRequest(recipe, size, { ...request, ...bad }), /parameter_mismatch/)
  assert.throws(() => spriteRequest(recipe, size, {}), /parameter_mismatch/)
  assert.throws(() => spriteRequest(recipe, { width: 2035, height: 2035 }, request), /resource_limit/)
  assert.throws(() => spriteRequest(recipe, { width: 2000, height: 2000 }, { ...request, smoothing: 8 }), /resource_limit/)
})

test('frame metadata must describe the exact source atlas and row-major frame order', () => {
  const grid = { frameWidth: 16, frameHeight: 8 }
  const animation = { frame_width: 16, frame_height: 8, columns: 2, frame_count: 4, delays_ms: Array(4).fill([100, 1]) }
  const verify = data => checkFrameGrid(Buffer.from(JSON.stringify(data)), size, grid)
  assert.deepEqual(verify({ ...size, animation }), [[0, 0], [16, 0], [0, 8], [16, 8]])
  for (const change of [{ columns: 1 }, { frame_count: 5 }, { frame_width: 17 }, { frame_height: 4 }, { delays_ms: [] }]) {
    assert.throws(() => verify({ ...size, animation: { ...animation, ...change } }), assert.AssertionError)
  }
  assert.throws(() => verify({ ...size, width: 64, animation }), assert.AssertionError)
  assert.throws(() => checkFrameGrid(Buffer.from('{'), size, grid), SyntaxError)
  const duplicate = JSON.stringify({ ...size, animation }).replace('{', '{"width":11,')
  assert.throws(() => checkFrameGrid(Buffer.from(duplicate), size, grid), /ambiguous/)
})

test('RGBA PNG validation bounds inflation and rejects surplus streams even with correct CRC', () => {
  const dimensions = { width: 1, height: 1 }
  const png = Buffer.from(encode({ ...dimensions, depth: 8, channels: 4, data: Uint8Array.of(0, 0, 0, 255) }))
  assert.deepEqual([...boundedRgbaDecode(png, dimensions).data], [0, 0, 0, 255])
  const idat = bytes => {
    const chunk = Buffer.alloc(12 + bytes.length)
    chunk.writeUInt32BE(bytes.length)
    chunk.write('IDAT', 4)
    bytes.copy(chunk, 8)
    chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4)
    return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(-12)])
  }
  const stream = deflateSync(Buffer.alloc(5))
  assert.throws(() => boundedRgbaDecode(idat(deflateSync(Buffer.alloc(6))), dimensions), { code: 'ERR_BUFFER_TOO_LARGE' })
  assert.throws(() => boundedRgbaDecode(idat(Buffer.concat([stream, stream])), dimensions), assert.AssertionError)
})
