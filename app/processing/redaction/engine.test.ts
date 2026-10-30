import assert from 'node:assert/strict'
import test from 'node:test'
import { applyRedactions, detectSensitiveData, validateRedactedText } from './engine'
import { defaultRedactionOptions } from './types'
import { passesLuhn } from './detectors/credit-card'
import { RedactionError } from './validation'

const options = defaultRedactionOptions()
test('five detectors use original Unicode offsets and valid boundaries', () => {
  const input = '你好😀\r\nemail: user+tag@example.com\nphone: +1 (415) 555-0123\n中国: 13800138000\nip: 192.168.1.100\ncard: 4111 1111 1111 1111\npassword: "fictional password"'
  const matches = detectSensitiveData(input, options)
  assert.equal(matches.length, 6)
  assert.deepEqual(matches.map(match => match.type), ['email', 'phone', 'phone', 'ip', 'card', 'token'])
  assert.equal(matches[0]!.location?.line, 2)
  assert.equal(input.slice(matches[0]!.start, matches[0]!.end), 'user+tag@example.com')
  assert.ok(matches.every(match => match.maskedPreview !== input.slice(match.start, match.end)))
  assert.equal(applyRedactions(input, matches, options).split('[REDACTED]').length - 1, 6)
  assert.deepEqual(detectSensitiveData(input, options), matches)
})

test('invalid IP, card and ordinary numeric IDs are rejected', () => {
  const input = '999.1.2.3 256.3.4.5 001.2.3.4 1.2.3.4.5 12345678901234567890 4111-1111-1111-1112 0000000000000000'
  assert.deepEqual(detectSensitiveData(input, options), [])
  assert.equal(passesLuhn('4111111111111111'), true)
  assert.equal(passesLuhn('378282246310005'), true)
  assert.equal(passesLuhn('0000000000000000'), false)
})

test('tokens use conservative context and prefixes; overlapping values merge', () => {
  const text = 'Authorization: Bearer fictionalBearerToken123456\nJWT eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmaWN0aW9uIn0.ZmFrZXNpZ25hdHVyZQ\nkey sk-testfictional1234567890\nrandom abcdefghijklmnopqrstuvwxyz1234567890'
  const matches = detectSensitiveData(text, { ...options, detectionTypes: ['token'] })
  assert.equal(matches.length, 3)
  assert.equal(matches[0]!.start, text.indexOf('Bearer'))
  assert.ok(matches.every(match => match.maskedPreview === '••••••••'))
  assert.equal(detectSensitiveData('password: user@example.com', options).length, 1)
})

test('Keep, manual overlap union and type-specific partial masking are deterministic', () => {
  const text = 'user@example.com user@example.com 4111111111111111 13800138000 10.0.0.1'
  const matches = detectSensitiveData(text, options, { manualRanges: [{ start: 0, end: 4 }] })
  assert.equal(matches[0]!.type, 'manual')
  matches[1]!.decision = 'keep'
  const output = applyRedactions(text, matches, { ...options, style: 'partial' })
  assert.ok(output.includes('user@example.com'))
  assert.ok(output.includes('•••• •••• •••• 1111'))
  assert.ok(output.includes('••••••00'))
  assert.ok(output.includes('10.0.xxx.xxx'))
  validateRedactedText(text, output, matches, { ...options, style: 'partial' })
})

test('custom replacement is literal; unsafe options and split surrogate selections fail', () => {
  const text = '😀 user@example.com'
  const matches = detectSensitiveData(text, options)
  assert.equal(applyRedactions(text, matches, { ...options, style: 'custom', replacement: '$& "<private>"' }), '😀 $& "<private>"')
  assert.throws(() => detectSensitiveData(text, { ...options, style: 'custom', replacement: '\0bad' }), RedactionError)
  assert.throws(() => detectSensitiveData(text, options, { manualRanges: [{ start: 1, end: 3 }] }), RedactionError)
  assert.throws(() => validateRedactedText(text, text, matches, options), RedactionError)
})

test('long nonmatching text completes without catastrophic regex backtracking', () => {
  const input = 'a'.repeat(1_000_000) + '\nuser@example.com'
  const started = performance.now()
  const matches = detectSensitiveData(input, options)
  assert.equal(matches.length, 1)
  assert.ok(performance.now() - started < 3000)
})

test('formatted international and Chinese phones, escaped secrets and manual single characters', () => {
  for (const phone of ['+44 (20) 7946 0958', '+86 138 0013 8000', '138-0013-8000', '(415) 555-0123']) assert.equal(detectSensitiveData(phone, options).filter(match => match.type === 'phone').length, 1, phone)
  const text = 'password: "fictional\\"with spaces"'
  const matches = detectSensitiveData(text, options)
  assert.equal(text.slice(matches[0]!.start, matches[0]!.end), 'fictional\\"with spaces')
  const manual = detectSensitiveData('E', options, { manualRanges: [{ start: 0, end: 1 }] })
  validateRedactedText('E', applyRedactions('E', manual, options), manual, options)
})

test('punctuation around IPv4 is preserved and overlapping manual ranges union without duplicate replacement', () => {
  const text = 'Address: 192.168.1.1.'
  assert.equal(applyRedactions(text, detectSensitiveData(text, options), options), 'Address: [REDACTED].')
  const overlap = detectSensitiveData('abcdef', options, { manualRanges: [{ start: 0, end: 3 }, { start: 2, end: 5 }] })
  assert.equal(overlap.length, 1)
  assert.equal(applyRedactions('abcdef', overlap, options), '[REDACTED]f')
})

test('a generated redaction label is not treated as another password or Authorization credential', () => {
  assert.deepEqual(detectSensitiveData('password: [REDACTED]\npassword: "[REDACTED]"\nAuthorization: [REDACTED]', options), [])
})

test('review locations mask credentials inside JSON keys and sheet names', () => {
  const path = '$["sk-testfictional1234567890"].contact'
  const json = detectSensitiveData('user@example.com', options, { location: { kind: 'json', path } })
  assert.equal(json[0]!.location?.path, '$["[REDACTED]"].contact')
  const cell = detectSensitiveData('13800138000', options, { location: { kind: 'cell', sheet: 'user@example.com', cell: 'B12' } })
  assert.equal(cell[0]!.location?.sheet, '[REDACTED]')
  assert.equal(cell[0]!.location?.cell, 'B12')
  const normal = detectSensitiveData('13800138000', options, { location: { kind: 'cell', sheet: 'Sheet1', cell: 'B12' } })
  assert.equal(normal[0]!.location?.sheet, 'Sheet1')
})
