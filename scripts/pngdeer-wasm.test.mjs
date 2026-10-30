import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { encode, decode, convertIndexedToRgb } from 'fast-png'
import init, { compress } from '../public/vendor/pngdeer/e7446d6e/pngdeer_wasm.js'

const bytes = await readFile(new URL('../public/vendor/pngdeer/e7446d6e/pngdeer_wasm_bg.wasm', import.meta.url))
const wasm = await init({ module_or_path: bytes })
test('vendored WASM uses ordinary unshared memory and no thread-pool entry point', () => {
  assert.equal(wasm.memory.buffer instanceof ArrayBuffer, true)
  assert.equal(WebAssembly.Module.imports(new WebAssembly.Module(bytes)).some(item => item.kind === 'memory'), false)
  assert.equal(Object.keys(wasm).some(key => /thread_pool|ThreadPool|thread_start/.test(key)), false)
})

for (const [name, width, height, channels] of [['small RGB', 32, 32, 3], ['transparent RGBA', 128, 96, 4], ['larger RGB', 800, 600, 3]]) {
  test(`real automatic PNG compression: ${name}`, () => {
    const data = new Uint8Array(width * height * channels)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * channels
      data[i] = Math.round(255 * x / width)
      data[i + 1] = Math.round(255 * y / height)
      data[i + 2] = (x + y) % 256
      if (channels === 4) data[i + 3] = x < width / 4 ? 0 : 255
    }
    // fast-png only creates the test input. Production compression is exclusively pngdeer.
    const input = encode({ width, height, data, channels })
    const result = compress(input, undefined, undefined)
    try {
      const output = result.png
      const decoded = decode(output, { checkCrc: true })
      assert.equal(decoded.width, width)
      assert.equal(decoded.height, height)
      assert.ok(output.length)
      if (channels === 4) {
        const rgba = decoded.palette ? convertIndexedToRgb(decoded) : decoded.data
        assert.equal(rgba.length, width * height * 4)
        assert.equal(rgba[3], 0, 'transparent pixels remain transparent')
        assert.equal(rgba[(width - 1) * 4 + 3], 255, 'opaque pixels remain opaque')
      }
      const second = compress(output, undefined, undefined)
      try { assert.equal(decode(second.png, { checkCrc: true }).width, width) }
      finally { second.free() }
      console.log(`${name}: ${input.length} → ${output.length} bytes`)
    }
    finally { result.free() }
  })
}
test('real engine rejects malformed image data', () => {
  assert.throws(() => compress(new Uint8Array([1, 2, 3]), undefined, undefined))
})
