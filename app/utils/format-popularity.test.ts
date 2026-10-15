import assert from 'node:assert/strict'
import test from 'node:test'
import { formatPopularity } from './format-popularity'

const NEW = 'New'

test('missing or invalid popularity stays distinct from a real zero', () => {
  assert.equal(formatPopularity(undefined, NEW), '—')
  for (const value of [null, undefined, NaN, Infinity, -Infinity, -1, 42.56]) {
    assert.equal(formatPopularity(value, NEW), '—')
  }
})

test('counts below ten read as the localized new label, never as a number', () => {
  for (const value of [0, 1, 4, 9]) assert.equal(formatPopularity(value, NEW), NEW)
  assert.equal(formatPopularity(4, '新'), '新')
  assert.equal(formatPopularity(9, '新着'), '新着')
  assert.equal(formatPopularity(9, 'Nuevo'), 'Nuevo')
})

test('counts from ten use integers and compact K/M values', () => {
  for (const [value, display] of [
    [10, '10'], [42, '42'], [99, '99'], [999, '999'],
    [1000, '1K'], [1240, '1.2K'], [12400, '12.4K'], [100000, '100K'],
    [999950, '1M'], [1200000, '1.2M'],
  ] as const) assert.equal(formatPopularity(value, NEW), display)
})

test('unknown data never degrades into the new state', () => {
  for (const value of [null, undefined, NaN, -1]) assert.equal(formatPopularity(value, NEW), '—')
})
