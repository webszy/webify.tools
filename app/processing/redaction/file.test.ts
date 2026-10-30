import assert from 'node:assert/strict'
import test from 'node:test'
import Papa from 'papaparse'
import { defaultRedactionOptions } from './types'
import { exportDocument, prepareFile, scanDocument } from './file-adapters'
import { encodeText, decodeText } from './file-adapters/encoding'

const options = defaultRedactionOptions()
async function redact(name: string, bytes: Uint8Array, replacement = '[REDACTED]') {
  const file = new File([bytes as Uint8Array<ArrayBuffer>], name)
  const doc = await prepareFile(file), scan = scanDocument(doc, options)
  return { doc, scan, result: await exportDocument(doc, scan.matches, {}, { ...options, style: 'custom', replacement }, true) }
}

test('TXT, Markdown and LOG preserve UTF encodings, BOM and exact line endings', async () => {
  for (const name of ['fixture.txt', 'fixture.md', 'fixture.log']) for (const encoding of ['utf-8', 'utf-16le', 'utf-16be'] as const) for (const bom of [false, true]) {
    const input = '# 你好\r\n\tEmail: fictional@example.com\r\n<script>inert()</script>\n'
    const { result } = await redact(name, encodeText(input, { encoding, bom }))
    assert.deepEqual(decodeText(result.bytes), { text: input.replace('fictional@example.com', '[REDACTED]'), encoding, bom })
  }
})

test('JSON preserves duplicate keys, numeric precision and layout; replacements are JSON-escaped', async () => {
  const input = '{\n "x": 900719925474099312345, "x": ["fictional@example.com", {"password": "fictional-password"}], "flag": false\n}'
  const { result, scan } = await redact('fixture.json', new TextEncoder().encode(input), '"<private>\\"')
  const output = decodeText(result.bytes).text
  assert.equal(scan.matches.length, 2)
  assert.ok(output.includes('900719925474099312345'))
  assert.equal((output.match(/"x"/g) ?? []).length, 2)
  assert.equal(JSON.parse(output).x[0], '"<private>\\"')
  assert.equal(JSON.parse(output).flag, false)
})

test('CSV keeps quoted multiline cells and rows, escaping replacements and formula prefixes', async () => {
  const input = 'name,email,password\r\n"A, B","fictional@example.com","test\r\nsecret"\r\n=SUM(1),hello,normal'
  const { result } = await redact('fixture.csv', new TextEncoder().encode(input), '=HYPERLINK("x,y")')
  const parsed = Papa.parse<string[]>(decodeText(result.bytes).text, { delimiter: ',' })
  assert.equal(parsed.errors.length, 0)
  assert.deepEqual(parsed.data.map(row => row.length), [3, 3, 3])
  assert.equal(parsed.data[1]![0], 'A, B')
  assert.equal(parsed.data[1]![1], '\'=HYPERLINK("x,y")')
  assert.equal(parsed.data[2]![0], "'=SUM(1)")
})

test('invalid encoding, malformed JSON/CSV and forged binary extensions fail safely', async () => {
  await assert.rejects(() => prepareFile(new File([new Uint8Array([0xff, 0xff, 0xff])], 'bad.txt')))
  await assert.rejects(() => prepareFile(new File(['{bad}'], 'bad.json')))
  await assert.rejects(() => prepareFile(new File(['"unclosed'], 'bad.csv')))
  await assert.rejects(() => prepareFile(new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0])], 'fake.txt')))
})

test('JSON sensitive non-string scalars require explicit type-change confirmation', async () => {
  const input = '{"password": 12345, "enabled": true, "huge": 900719925474099312345}'
  const doc = await prepareFile(new File([input], 'scalar.json'))
  const scan = scanDocument(doc, options)
  assert.equal(scan.confirmation, 'json')
  await assert.rejects(() => exportDocument(doc, scan.matches, {}, options, false), /confirmationRequired/)
  const result = await exportDocument(doc, scan.matches, {}, options, true)
  const output = decodeText(result.bytes).text
  assert.equal(JSON.parse(output).password, '[REDACTED]')
  assert.equal(JSON.parse(output).enabled, true)
  assert.ok(output.includes('900719925474099312345'))
})

test('CSV formula protection covers whitespace and custom quoted values while retaining row dimensions', async () => {
  const { result } = await redact('formula.csv', new TextEncoder().encode('field,value\n+1,fictional@example.com\n\tvalue,safe\n'), '@SUM(1,2)')
  const data = Papa.parse<string[]>(decodeText(result.bytes).text, { delimiter: ',' }).data
  assert.equal(data[1]![0], "'+1")
  assert.equal(data[1]![1], "'@SUM(1,2)")
  assert.equal(data[2]![0], "'\tvalue")
  assert.deepEqual(data.map(row => row.length), [2, 2, 2, 1])
})
