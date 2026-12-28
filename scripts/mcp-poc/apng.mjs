import assert from 'node:assert/strict'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { convertIndexedToRgb, decode } from 'fast-png'
import { PNGDEER_MAX_BYTES, PNGDEER_MAX_PIXELS, PNGDEER_MAX_SIDE } from '../../app/processing/pngdeer/constraints.ts'
import { boundedRgbaDecode } from './alpha-icon.mjs'
import { labLimits } from './local-session.mjs'

const signature = Buffer.from('89504e470d0a1a0a', 'hex')

function chunk(type, data = Buffer.alloc(0)) {
  const bytes = Buffer.alloc(12 + data.length)
  bytes.writeUInt32BE(data.length)
  bytes.write(type, 4)
  bytes.set(data, 8)
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
  return bytes
}

function numbers(...values) {
  const data = Buffer.alloc(values.length * 4)
  for (const [i, value] of values.entries()) data.writeUInt32BE(value, i * 4)
  return data
}

// Flat colors make every composed pixel testable, including the stripe with
// zero alpha and the partially transparent overlap. Uncompressed scanlines
// provide room for a genuine size reduction without adding unrelated metadata.
function plane(width, height, color) {
  const row = Buffer.alloc(width * 4 + 1)
  for (let x = 0; x < width; x++) row.set(color(x), x * 4 + 1)
  return deflateSync(Buffer.concat(Array(height).fill(row)), { level: 0 })
}

export function pngSample(kind) {
  assert.ok(['tiny', 'png', 'apng', 'poster'].includes(kind))
  const isAnimated = kind === 'apng' || kind === 'poster'
  const sample = { name: 'MCP_SYNTH_' + kind + (isAnimated ? '.apng' : '.png'), mime: 'image/png', isAnimated }
  if (kind === 'tiny') {
    // The existing fallback fixture from scripts/pngdeer.e2e.mjs.
    const data = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
    return { ...sample, width: 1, height: 1, frames: 1, data }
  }

  const width = 32
  const height = 24
  const base = x => x >= 24 ? [0, 0, 0, 0] : [255, 0, 0, 255]
  const parts = [signature, chunk('IHDR', Buffer.concat([numbers(width, height), Buffer.from([8, 6, 0, 0, 0])]))]
  const frames = [
    [width, height, 0, 0, 7, 0, 0, 0, base],
    [20, 12, 8, 4, 1, 8, 2, 1, () => [0, 0, 255, 128]],
    [12, 12, 12, 8, 2, 10, 1, 0, () => [0, 255, 0, 255]],
    [8, 8, 20, 14, 3, 10, 0, 0, () => [255, 255, 0, 255]],
  ]
  if (!isAnimated) {
    parts.push(chunk('IDAT', plane(width, height, x => x < 8 ? [0, 0, 255, 128] : base(x))))
  } else {
    parts.push(chunk('acTL', numbers(frames.length, 3)))
    if (kind === 'poster') parts.push(chunk('IDAT', plane(width, height, () => [255, 0, 255, 255])))
    let sequence = 0
    for (const [w, h, x, y, n, d, dispose, blend, color] of frames) {
      const control = Buffer.alloc(6)
      control.writeUInt16BE(n)
      control.writeUInt16BE(d, 2)
      control.set([dispose, blend], 4)
      parts.push(chunk('fcTL', Buffer.concat([numbers(sequence++, w, h, x, y), control])))
      const data = plane(w, h, color)
      parts.push(sequence === 1 && kind !== 'poster' ? chunk('IDAT', data) : chunk('fdAT', Buffer.concat([numbers(sequence++), data])))
    }
  }
  parts.push(chunk('IEND'))
  return { ...sample, width, height, frames: isAnimated ? frames.length : 1, data: Buffer.concat(parts) }
}

// Closed test-host profile. Parse structure independently of the page and the
// codec. Never pass unbounded streams or unknown ancillary data to a decoder.
function parse(bytes) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length <= Math.min(labLimits.bytes, PNGDEER_MAX_BYTES), 'resource_limit')
  assert.ok(bytes.subarray(0, 8).equals(signature), 'PNG signature')
  const parts = []
  for (let start = signature.length; start < bytes.length;) {
    const end = start + 8 + bytes.readUInt32BE(start)
    assert.ok(end + 4 <= bytes.length && parts.length < 1024, 'PNG chunk bounds')
    assert.equal(crc32(bytes.subarray(start + 4, end)), bytes.readUInt32BE(end), 'PNG CRC')
    parts.push({ type: bytes.toString('latin1', start + 4, start + 8), data: bytes.subarray(start + 8, end) })
    start = end + 4
  }
  const types = parts.map(p => p.type).join(',')
  assert.match(types, /^IHDR,(acTL,)?(PLTE,(tRNS,)?)?(fcTL,)?(IDAT,)+(fcTL,(fdAT,)+)*IEND$/, 'unsupported PNG structure')
  assert.equal(parts.at(-1).data.length, 0)
  const header = parts[0].data
  assert.equal(header.length, 13)
  const width = header.readUInt32BE()
  const height = header.readUInt32BE(4)
  const [depth, type] = header.subarray(8)
  const animated = parts[1].type === 'acTL'
  if (animated) assert.equal(parts[1].data.length, 8)
  const frames = animated ? parts[1].data.readUInt32BE() : 1
  assert.ok(width && height && frames && Math.max(width, height) <= PNGDEER_MAX_SIDE, 'resource_limit')
  assert.ok(width * height * frames <= Math.min(labLimits.pixels, PNGDEER_MAX_PIXELS), 'resource_limit')
  assert.ok(header.subarray(10).every(v => v === 0), 'missing_host_capability')
  const palette = parts.filter(p => p.type === 'PLTE' || p.type === 'tRNS')
  if (type === 3) {
    assert.ok([1, 2, 4, 8].includes(depth))
    const colors = palette[0]?.data.length / 3
    assert.ok(Number.isInteger(colors) && colors > 0 && colors <= 2 ** depth)
    if (palette[1]) assert.ok(palette[1].data.length > 0 && palette[1].data.length <= colors)
  } else assert.ok((type === 4 || type === 6) && depth === 8 && !palette.length, 'missing_host_capability')

  const idat = []
  const controls = []
  let seq = 0
  for (const { type, data } of parts) {
    if (type === 'IDAT') idat.push(data)
    if (type === 'fcTL' || type === 'fdAT') {
      assert.ok(animated && data.length > 4)
      assert.equal(data.readUInt32BE(), seq++, 'APNG sequence')
    }
    if (type === 'fdAT') controls.at(-1).chunks.push(data.subarray(4))
    if (type !== 'fcTL') continue
    assert.equal(data.length, 26)
    const [w, h, x, y] = [4, 8, 12, 16].map(offset => data.readUInt32BE(offset))
    const dispose = data[24]
    const blend = data[25]
    assert.ok(w && h && x + w <= width && y + h <= height && dispose <= 2 && blend <= 1, 'APNG frame control')
    if (!idat.length) assert.ok(w === width && h === height && !x && !y, 'APNG default frame')
    controls.push({
      width: w, height: h, x, y, dispose, blend, chunks: idat.length ? [] : idat,
      delay: [data.readUInt16BE(20), data.readUInt16BE(22) || 100],
    })
  }
  assert.equal(controls.length, animated ? frames : 0, 'APNG frame count')
  const info = { width, height, animated, frames }
  if (animated) {
    info.defaultInAnimation = controls[0].chunks === idat
    info.plays = parts[1].data.readUInt32BE(4)
    info.delays = controls.map(frame => frame.delay)
  }
  return { info, header, palette, controls, idat }
}

// Reconstruct one *static* PNG for each data stream. fast-png decodes the
// scanlines and expands indexed transparency; APNG composition is checked below.
function decodePlane({ header, palette }, { width, height, chunks }) {
  const data = Buffer.concat(chunks)
  const ihdr = Buffer.concat([numbers(width, height), header.subarray(8)])
  const png = Buffer.concat([signature, chunk('IHDR', ihdr), ...palette.map(p => chunk(p.type, p.data)), chunk('IDAT', data), chunk('IEND')])
  if (ihdr[9] === 6) return boundedRgbaDecode(png, { width, height }).data
  const indexed = ihdr[9] === 3
  const expected = (Math.ceil(width * ihdr[8] * (indexed ? 1 : 2) / 8) + 1) * height
  const { buffer, engine } = inflateSync(data, { maxOutputLength: expected, info: true })
  assert.equal(engine.bytesWritten, data.length)
  assert.equal(buffer.length, expected)
  const image = decode(png, { checkCrc: true })
  if (indexed && palette.length === 2) return convertIndexedToRgb(image)
  const rgb = indexed ? convertIndexedToRgb(image) : image.data
  const rgba = new Uint8Array(width * height * 4)
  for (let p = 0; p < width * height; p++) {
    if (indexed) rgba.set([rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2], 255], p * 4)
    else rgba.set([rgb[p * 2], rgb[p * 2], rgb[p * 2], rgb[p * 2 + 1]], p * 4)
  }
  return rgba
}

function compose(parsed, poster) {
  const { info, controls, idat } = parsed
  const canvas = new Uint8Array(info.width * info.height * 4)
  return controls.map(frame => {
    const plane = frame.chunks === idat ? poster : decodePlane(parsed, frame)
    const previous = frame.dispose === 2 ? canvas.slice() : null
    for (let y = 0; y < frame.height; y++) {
      for (let x = 0; x < frame.width; x++) {
        const to = 4 * ((y + frame.y) * info.width + frame.x + x)
        const from = 4 * (y * frame.width + x)
        const alpha = plane[from + 3]
        if (!frame.blend) {
          canvas.set(plane.subarray(from, from + 4), to)
        } else if (alpha) {
          const under = canvas[to + 3] * (255 - alpha)
          const total = alpha * 255 + under
          for (let c = 0; c < 3; c++) canvas[to + c] = Math.round((plane[from + c] * alpha * 255 + canvas[to + c] * under) / total)
          canvas[to + 3] = Math.round(total / 255)
        }
      }
    }
    const visible = canvas.slice()
    if (previous) canvas.set(previous)
    if (frame.dispose === 1) {
      for (let y = frame.y; y < frame.y + frame.height; y++) {
        const offset = (y * info.width + frame.x) * 4
        canvas.fill(0, offset, offset + 4 * frame.width)
      }
    }
    return visible
  })
}

function read(parsed) {
  const poster = decodePlane(parsed, { ...parsed.info, chunks: parsed.idat })
  return { poster, canvases: compose(parsed, poster) }
}

export function inspectPng(bytes) {
  const parsed = parse(bytes)
  read(parsed)
  return parsed.info
}

// These flat-color fixtures require equality. This is intentionally stronger
// than the automatic optimizer's general (potentially lossy) product promise.
export function verifyPng(original, output) {
  const source = parse(original)
  const result = parse(output)
  const { info: actual } = result
  for (const key of ['width', 'height', 'animated', 'frames', 'plays', 'defaultInAnimation']) {
    assert.equal(actual[key], source.info[key], key)
  }
  const expected = read(source)
  const { poster, canvases } = read(result)
  assert.ok(Buffer.compare(expected.poster, poster) === 0, 'PNG default pixels')
  for (const [i, canvas] of canvases.entries()) {
    const [n, d] = actual.delays[i]
    const [a, b] = source.info.delays[i]
    assert.equal(n * b, a * d, 'APNG delay')
    assert.ok(Buffer.compare(canvas, expected.canvases[i]) === 0, 'APNG composed RGBA frame ' + i)
  }
  return { ...actual, comparedPixels: actual.width * actual.height * actual.frames, maxChannelError: 0 }
}
