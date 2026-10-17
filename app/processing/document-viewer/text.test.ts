import assert from 'node:assert/strict'
import test from 'node:test'
import { ProcessingError } from '../errors'
import { VIEWER_NO_CONTENT_MESSAGE } from './messages'
import { VIEWER_TEXT_PREVIEW_LIMIT, decodeTextBytes, parsePlainText } from './text'

/**
 * TXT is the one format that can be made absolutely safe, and the guarantee is
 * structural rather than a filter: the parser returns a JavaScript string and the
 * page binds it with a text interpolation. No element is ever created to interpret
 * the content, so the only thing to test is that the string comes back unaltered —
 * a `<script>` in a text file must survive as those exact characters.
 */

const encoder = new TextEncoder()

/** Payloads from the security spec §3, plus the adjacent shapes. */
const TEXT_PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)></svg>',
  '<iframe src="https://attacker.example"></iframe>',
  '<a href="javascript:alert(1)">click</a>',
  '<object data="javascript:alert(1)"></object>',
  '<style>@import url("https://attacker.example/x.css");</style>',
  '<meta http-equiv="refresh" content="0;url=https://attacker.example">',
  '&lt;script&gt;alert(1)&lt;/script&gt;',
  'javascript:alert(1)',
  '{"__proto__":{"polluted":true}}',
  '{{ 7 * 7 }}',
  '<%= process.env.SECRET %>',
]

for (const payload of TEXT_PAYLOADS) {
  test(`returns the payload as literal text: ${payload.slice(0, 40)}`, () => {
    const { text } = parsePlainText(encoder.encode(payload))
    assert.equal(text, payload)
  })
}

test('decodes UTF-8 by default', () => {
  assert.equal(parsePlainText(encoder.encode('héllo — 中文 🎉')).text, 'héllo — 中文 🎉')
})

test('honours a byte-order mark instead of guessing at the encoding', () => {
  const utf8 = new Uint8Array([0xef, 0xbb, 0xbf, ...encoder.encode('héllo')])
  assert.equal(parsePlainText(utf8).text, 'héllo')

  const utf16le = new Uint8Array([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00])
  assert.equal(parsePlainText(utf16le).text, 'hi')

  const utf16be = new Uint8Array([0xfe, 0xff, 0x00, 0x68, 0x00, 0x69])
  assert.equal(parsePlainText(utf16be).text, 'hi')

  // The BOM itself is never part of the document.
  assert.equal(decodeTextBytes(utf8).charCodeAt(0), 'h'.charCodeAt(0))
})

test('normalizes line endings so the preview does not show stray carriage returns', () => {
  assert.equal(parsePlainText(encoder.encode('a\r\nb\rc\nd')).text, 'a\nb\nc\nd')
})

test('strips control characters that carry no meaning in a preview', () => {
  assert.equal(parsePlainText(encoder.encode('a\u0000b\u0007c\u001bd')).text, 'abcd')
  // Tab and newline are kept: they are layout, not noise.
  assert.equal(parsePlainText(encoder.encode('a\tb\nc')).text, 'a\tb\nc')
})

test('caps a very large file instead of locking up the tab', () => {
  const huge = 'x'.repeat(VIEWER_TEXT_PREVIEW_LIMIT + 5_000)
  const preview = parsePlainText(encoder.encode(huge))
  assert.equal(preview.truncated, true)
  assert.equal(preview.text.length, VIEWER_TEXT_PREVIEW_LIMIT)

  const small = parsePlainText(encoder.encode('short'))
  assert.equal(small.truncated, false)
})

test('refuses a file with no visible content', () => {
  for (const bytes of [encoder.encode(''), encoder.encode('   \n\t\n  '), encoder.encode('\u0000\u0007')]) {
    assert.throws(
      () => parsePlainText(bytes),
      (error: unknown) => error instanceof ProcessingError
        && error.code === 'invalid-input'
        && error.message === VIEWER_NO_CONTENT_MESSAGE,
    )
  }
})

test('replaces invalid UTF-8 rather than throwing', () => {
  const bytes = new Uint8Array([0x61, 0xff, 0xfe, 0x62])
  assert.equal(parsePlainText(bytes).text, 'a\uFFFD\uFFFDb')
})
