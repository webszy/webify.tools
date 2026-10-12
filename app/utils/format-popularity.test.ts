import assert from 'node:assert/strict'
import test from 'node:test'
import { formatPopularity } from './format-popularity'

test('missing or invalid popularity stays distinct from a real zero', () => {
  assert.equal(formatPopularity(), '-')
  for (const value of [null, undefined, NaN, Infinity, -Infinity, -1]) {
    assert.equal(formatPopularity(value), '-')
  }
  assert.equal(formatPopularity(0), '0.0')
})

test('real popularity retains the existing decimal and compact formatting', () => {
  assert.equal(formatPopularity(42), '42.0')
  assert.equal(formatPopularity(42.56), '42.6')
  assert.equal(formatPopularity(999.9), '999.9')
  assert.equal(formatPopularity(999.95), '1.0K')
  assert.equal(formatPopularity(1_250), '1.3K')
  assert.equal(formatPopularity(999_950), '1.0M')
  assert.equal(formatPopularity(1_250_000), '1.3M')
})
