import assert from 'node:assert/strict'
import test from 'node:test'
import { ThumbnailError } from './errors'
import {
  layoutThumbnailText,
  segmentGraphemes,
  TITLE_MAX_LINES,
  titleMaxWidth,
  thumbnailFont,
  wrapTitle,
} from './text'
import type { ThumbnailTextPosition, ThumbnailTextSize } from './types'

/**
 * Deterministic stand-in for `measureText`: one em per CJK character, half an em
 * per Latin character, so every expectation below is arithmetic rather than a
 * guess about a real font.
 */
function measure(text: string, font: string) {
  const size = Number(/(\d+)px/.exec(font)?.[1] ?? 16)
  let width = 0
  for (const character of text) {
    width += /[\u1100-\u11FF\u2E80-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/u.test(character)
      ? size
      : size * 0.5
  }
  return width
}

function layout(text: string, options: {
  width?: number
  height?: number
  size?: ThumbnailTextSize
  position?: ThumbnailTextPosition
} = {}) {
  return layoutThumbnailText({
    text,
    size: options.size ?? 'large',
    position: options.position ?? 'bottom',
    width: options.width ?? 1920,
    height: options.height ?? 1080,
    measure,
  })
}

function joined(result: { lines: string[] }) {
  return result.lines.join(' ')
}

test('a short title stays on one line at the largest size', () => {
  const result = layout('My Best Run')
  assert.deepEqual(result.lines, ['My Best Run'])
  assert.equal(result.fontSize, Math.round(1920 * 0.085))
  assert.equal(result.font, thumbnailFont(result.fontSize))
  assert.equal(result.lineHeight, result.fontSize * 1.2)
})

test('text sizes scale with the output width, not with a fixed pixel value', () => {
  const large = layout('Title', { size: 'large' })
  const medium = layout('Title', { size: 'medium' })
  const small = layout('Title', { size: 'small' })
  assert.ok(large.fontSize > medium.fontSize && medium.fontSize > small.fontSize)
  const scaled = layout('Title', { size: 'large', width: 960, height: 540 })
  assert.equal(scaled.fontSize, Math.round(large.fontSize / 2))
})

test('long English text wraps on word boundaries and keeps every word', () => {
  const text = 'How I built a completely private video thumbnail tool in one weekend'
  const result = layout(text, { width: 640, height: 360 })
  assert.ok(result.lines.length > 1)
  assert.ok(result.lines.length <= TITLE_MAX_LINES)
  assert.deepEqual(joined(result).split(/\s+/), text.split(/\s+/))
  for (const line of result.lines) assert.ok(measure(line, result.font) <= titleMaxWidth(640) + 0.001, line)
})

test('Chinese text breaks between characters and loses nothing', () => {
  const text = '如何用浏览器本地生成视频封面图'
  const result = layout(text, { width: 400, height: 300, size: 'large' })
  assert.ok(result.lines.length > 1)
  assert.equal(result.lines.join(''), text)
  for (const line of result.lines) assert.ok(measure(line, result.font) <= titleMaxWidth(400) + 0.001, line)
})

test('mixed Chinese, English, numbers and punctuation all survive layout', () => {
  const text = '2026 年度最佳视频封面 Top 10（实测）'
  const result = layout(text, { width: 800, height: 450, size: 'medium' })
  assert.equal(result.lines.join('').replace(/\s+/g, ''), text.replace(/\s+/g, ''))
})

test('a closing mark never opens a line', () => {
  const text = '这个封面工具真的很好用。'
  const result = layout(text, { width: 260, height: 260, size: 'large' })
  for (const line of result.lines.slice(1)) {
    assert.doesNotMatch(line, /^[。，、！？）】」]/u, line)
  }
})

test('an unbroken English word is split rather than overflowing', () => {
  const text = 'Supercalifragilisticexpialidocious'
  const result = layout(text, { width: 400, height: 300 })
  assert.ok(result.lines.length > 1)
  assert.equal(result.lines.join(''), text)
  for (const line of result.lines) assert.ok(measure(line, result.font) <= titleMaxWidth(400) + 0.001, line)
})

test('emoji and their modifiers are never cut in half', () => {
  const family = '👨‍👩‍👧‍👦'
  const text = `${family}${family}${family}${family}`
  assert.equal(segmentGraphemes(family).length, 1)
  const result = layout(text, { width: 300, height: 300, size: 'large' })
  for (const line of result.lines) {
    assert.equal(segmentGraphemes(line).every(grapheme => grapheme === family), true, line)
  }
})

test('a title near the 80 character limit still fits by shrinking the font', () => {
  const text = 'A'.repeat(80)
  const result = layout(text, { width: 1280, height: 720 })
  assert.ok(result.lines.length <= TITLE_MAX_LINES)
  assert.equal(result.lines.join(''), text)
  assert.ok(result.fontSize < Math.round(1280 * 0.085), 'font had to shrink')
  assert.ok(result.fontSize >= 12)
})

test('a title that cannot fit three lines is reported, not truncated', () => {
  const text = '这是一个非常长的标题用来验证无法排版时会明确报错而不是静默截断文字内容并且还要更长一些直到真的放不下为止'
  assert.throws(() => layout(text, { width: 120, height: 120 }), (error: unknown) => {
    return error instanceof ThumbnailError && error.reason === 'title-too-long'
  })
})

test('positions are computed from the output height', () => {
  const top = layout('Title', { position: 'top' })
  const center = layout('Title', { position: 'center' })
  const bottom = layout('Title', { position: 'bottom' })
  assert.ok(top.top < center.top && center.top < bottom.top)
  assert.ok(Math.abs(top.top - Math.round(1080 * 0.05)) < 0.001)
  assert.ok(Math.abs(bottom.top + bottom.blockHeight + Math.round(1080 * 0.05) - 1080) < 0.001)
  assert.ok(Math.abs(center.top - (1080 - center.blockHeight) / 2) < 0.001)
})

test('a text block never starts above the canvas or ends below it', () => {
  for (const position of ['top', 'center', 'bottom'] as const) {
    const result = layout('Two words', { position, width: 4096, height: 512 })
    assert.ok(result.top >= 0, `${position} top`)
    assert.ok(result.top + result.blockHeight <= 512 + 0.001, `${position} bottom`)
  }
})

test('empty or whitespace-only titles are rejected before drawing', () => {
  assert.throws(() => layout('   '), /title/i)
  assert.throws(() => layout('\n\t'), /title/i)
})

test('oversized titles and text that cannot fit a tiny image are rejected', () => {
  assert.throws(() => layout('A'.repeat(81)), /80 characters/)
  assert.throws(() => layout('Title', { width: 64, height: 8 }), /too tall/)
  assert.throws(() => layout('界', { width: 8, height: 64 }), /too long/)
})

test('wrapping is stable for repeated calls with the same input', () => {
  const first = wrapTitle('one two three four five six seven', 300, thumbnailFont(40), measure)
  const second = wrapTitle('one two three four five six seven', 300, thumbnailFont(40), measure)
  assert.deepEqual(first, second)
  assert.deepEqual(first.join(' ').split(' '), 'one two three four five six seven'.split(' '))
})
