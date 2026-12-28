import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { decode } from 'fast-png'
import jsQR from 'jsqr'
import { QR_PNG_SIZE as side } from '../../app/processing/qr-generator/render.ts'
import { boundedRgbaDecode, structure } from './alpha-icon.mjs'
import { labLimits } from './local-session.mjs'
import { inspectSvg } from './svg-inert.mjs'

const dimensions = { width: side, height: side }

function pngPixels(bytes) {
  if (bytes[25] === 6) return boundedRgbaDecode(bytes, dimensions).data
  // The tool requests an opaque canvas. Accept a native RGB8 export too.
  const compressed = Buffer.concat(structure(bytes, 2, dimensions))
  const expected = side * (3 * side + 1)
  const { buffer, engine } = inflateSync(compressed, { maxOutputLength: expected, info: true })
  assert.ok(engine.bytesWritten === compressed.length && buffer.length === expected)
  const { data, channels, depth } = decode(bytes, { checkCrc: true })
  assert.ok(channels === 3 && depth === 8 && data.length === side * side * 3)
  const rgba = new Uint8ClampedArray(side * side * 4).fill(255)
  for (let i = 0, p = 0; i < data.length; i += 3, p += 4) {
    rgba[p] = data[i]
    rgba[p + 1] = data[i + 1]
    rgba[p + 2] = data[i + 2]
  }
  return rgba
}

// Only qrcode's two paths. Interpret its horizontal strokes as runs of black
// modules in memory. No SVG renderer, browsing context, URL or script execution.
function svgPixels(bytes) {
  const root = inspectSvg(bytes)
  const modules = Number(root.getAttribute('viewBox').split(' ')[2])
  assert.ok(Number.isInteger(modules) && modules >= 29 && modules <= 185 && (modules - 29) % 4 === 0)
  const path = root.children[1].getAttribute('d')
  const canonical = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 ${modules} ${modules}" shape-rendering="crispEdges">`
    + `<path fill="#FFFFFF" d="M0 0h${modules}v${modules}H0z"/><path stroke="#000000" d="${path}"/></svg>\n`
  assert.ok(bytes.equals(Buffer.from(canonical)))
  const scale = Math.floor(side / modules)
  const width = scale * modules
  const data = new Uint8ClampedArray(width * width * 4).fill(255)
  const run = /(?:M([1-9]\d{0,2}) ([1-9]\d{0,2})\.5|m([1-9]\d{0,2}) 0)h([1-9]\d{0,2})/y
  let x = 0
  let y = 3
  while (run.lastIndex < path.length) {
    const command = run.exec(path)
    assert.ok(command)
    if (command[1]) {
      x = Number(command[1])
      assert.ok(Number(command[2]) > y)
      y = Number(command[2])
    } else x += Number(command[3])
    const end = x + Number(command[4])
    assert.ok(y >= 4 && y < modules - 4 && x >= 4 && end <= modules - 4)
    for (let row = y * scale; row < (y + 1) * scale; row++) {
      const stop = 4 * (row * width + end * scale)
      for (let i = 4 * (row * width + x * scale); i < stop; i += 4) {
        data[i] = data[i + 1] = data[i + 2] = 0
      }
    }
    x = end
  }
  return { data, width, modules }
}

// jsQR can correct damaged modules. Separately check the actual pixel grid,
// finder corners and white four-module border used by renderQr.
function checkGrid(data, width, modules) {
  const scale = Math.floor(side / modules)
  const start = Math.floor((width - scale * modules) / 2) + 4 * scale
  const end = start + (modules - 8) * scale
  const pixel = (x, y) => data[4 * (y * width + x)]
  assert.ok(pixel(start, start) === 0 && pixel(start, end - 1) === 0 && pixel(end - 1, start) === 0)
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x)
      const c = data[i]
      assert.ok((c === 0 || c === 255) && data[i + 1] === c && data[i + 2] === c && data[i + 3] === 255)
      if (x < start || x >= end || y < start || y >= end) assert.ok(c === 255)
      else assert.ok(c === pixel(x - (x - start) % scale, y - (y - start) % scale))
    }
  }
}

export async function verifyQr(bytes, { format, text }) {
  try {
    assert.ok(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= labLimits.outputBytes)
    assert.ok(typeof text === 'string' && text.length > 0 && (format === 'png' || format === 'svg'))
    const image = format === 'svg' ? svgPixels(bytes) : { data: pngPixels(bytes), width: side }
    const decoded = jsQR(image.data, image.width, image.width, { inversionAttempts: 'dontInvert' })
    assert.ok(decoded && decoded.data === text && Buffer.from(decoded.binaryData).equals(Buffer.from(text, 'utf8')))
    const modules = 21 + 4 * (decoded.version - 1) + 8
    if (format === 'svg') assert.ok(image.modules === modules)
    checkGrid(image.data, image.width, modules)
    return { format, ...dimensions }
  }
  catch {
    // Parser diagnostics, assertion diffs and decoded bytes can contain the payload.
    throw new Error('QR verification failed')
  }
}
