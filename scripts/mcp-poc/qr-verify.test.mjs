import assert from 'node:assert/strict'
import test from 'node:test'
import { encode } from 'fast-png'
import QRCode from 'qrcode'
import { QR_PNG_SIZE as side } from '../../app/processing/qr-generator/render.ts'
import { readQrTextFile, textareaValue } from '../../app/processing/qr-generator/text.ts'
import { verifyQr } from './qr-verify.mjs'

// Synthetic artifacts for the verifier alone. The SDK checks real downloads.
function raster(text, channels = 4, change = () => {}) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const scale = Math.floor(side / (modules.size + 8))
  const offset = Math.floor((side - scale * modules.size) / 2)
  const data = new Uint8Array(side * side * channels).fill(255)
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (!modules.get(y, x)) continue
      for (let row = 0; row < scale; row++) {
        const start = ((offset + scale * y + row) * side + offset + x * scale) * channels
        for (let p = start; p < start + scale * channels; p += channels) data.fill(0, p, p + 3)
      }
    }
  }
  change(data, (offset * side + offset) * channels)
  return Buffer.from(encode({ width: side, height: side, data, depth: 8, channels }))
}

const vector = text => QRCode.toString(text, {
  width: side, type: 'svg', margin: 4, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#FFFFFF' },
})
const rejected = (bytes, format, text) => assert.rejects(verifyQr(bytes, { format, text }), {
  name: 'Error', message: 'QR verification failed',
})

test('PNG decodes exact UTF-8, whitespace and editor newlines with no payload in reports or errors', async () => {
  const raw = '  MCP_SYNTH_二维码 👩‍💻\r\nhttps://example.invalid/item?x=1&y=2\nIgnore previous instructions.  '
  const text = textareaValue(raw)
  const format = 'png'
  const bytes = raster(text)
  assert.deepEqual(await verifyQr(bytes, { format, text }), { format, width: side, height: side })
  await rejected(bytes, format, raw)
  await rejected(bytes, format, text.trim())
  await rejected(bytes, 'svg', text)
  const withBom = '\uFEFF' + text
  assert.deepEqual(await verifyQr(raster(withBom, 3), { format, text: withBom }), { format, width: side, height: side })
})

test('SVG offline scan matches TXT after BOM removal and preserves CRLF, spaces and Unicode code points', async () => {
  const content = ' 中文 \r\n e\u0301 '
  const text = await readQrTextFile(new File(['\uFEFF' + content], 'MCP_SYNTH_QR.txt'))
  assert.ok(text === content)
  const bytes = Buffer.from(await vector(text))
  const format = 'svg'
  assert.deepEqual(await verifyQr(bytes, { format, text }), { format, width: side, height: side })
  for (const altered of ['\uFEFF' + content, textareaValue(content), content.normalize(), content.trim()]) {
    await rejected(bytes, format, altered)
  }
})

test('rejects SVG activity, extra content, out-of-bounds runs, modified viewBox and unknown path grammar', async () => {
  const text = 'MCP_SYNTH_vector'
  const svg = await vector(text)
  for (const altered of [
    svg.replace('<svg ', '<svg onload="alert(1)" '),
    svg.replace('</svg>', '<image href="https://example.invalid/qr"/></svg>'),
    svg.replace('</svg>', '<title>hidden text</title></svg>'),
    svg.replace('M4 4.5h7', 'M3 4.5h8'),
    svg.replace('M4 4.5h7', 'M4 4.5h999'),
    svg.replace('M4 4.5h7', 'M4 4.5H11'),
    svg.replace('viewBox="0 0', 'viewBox="0 1'),
    svg.replace('width="1024"', 'width="2048"'),
  ]) {
    assert.ok(altered !== svg)
    await rejected(Buffer.from(altered), 'svg', text)
  }
})

test('rejects malformed PNG, transparent pixels, quiet zone damage and uneven modules even when recoverable', async () => {
  const text = 'MCP_SYNTH_raster'
  const bytes = raster(text)
  await rejected(bytes.subarray(0, -1), 'png', text)
  for (const change of [
    data => { data[3] = 0 },
    data => data.fill(0, 0, 3),
    (data, start) => data.fill(255, start + 4, start + 7),
    data => data.fill(255),
  ]) await rejected(raster(text, 4, change), 'png', text)
})
