import assert from 'node:assert/strict'
import test from 'node:test'
import { formatPopularity } from './format-popularity'

test('missing or invalid popularity stays distinct from a real zero', () => {
  assert.equal(formatPopularity(), '—')
  for (const value of [null, undefined, NaN, Infinity, -Infinity, -1, 42.56]) {
    assert.equal(formatPopularity(value), '—')
  }
  assert.equal(formatPopularity(0), '0')
})

test('lifetime opens use integers and compact K/M values', () => {
  for (const [value, display] of [
    [0, '0'], [9, '9'], [42, '42'], [99, '99'], [999, '999'],
    [1000, '1K'], [1240, '1.2K'], [12400, '12.4K'], [100000, '100K'],
    [999950, '1M'], [1200000, '1.2M'],
  ] as const) assert.equal(formatPopularity(value), display)
})
