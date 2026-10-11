import assert from 'node:assert/strict'
import test from 'node:test'
import { parsePageRanges } from './ranges'

function groups(input: string, pageCount = 24) {
  const parsed = parsePageRanges(input, pageCount)
  if (!parsed.ok) throw new Error(parsed.message)
  return parsed.groups
}

function message(input: string, pageCount = 24) {
  const parsed = parsePageRanges(input, pageCount)
  assert.equal(parsed.ok, false)
  if (parsed.ok) throw new Error('expected an invalid range')
  return parsed.message
}

test('parses single pages, ranges, and mixed groups in written order', () => {
  assert.deepEqual(groups('1', 10), [[1]])
  assert.deepEqual(groups('1-3', 10), [[1, 2, 3]])
  assert.deepEqual(groups('1-3,5,8-10', 10), [[1, 2, 3], [5], [8, 9, 10]])
  assert.deepEqual(groups('1-3, 5, 7-9', 10), [[1, 2, 3], [5], [7, 8, 9]])
  assert.deepEqual(groups('8-10,1-3', 10), [[8, 9, 10], [1, 2, 3]])
  assert.deepEqual(groups('  1-3 , 5 , 8-10  ', 10), [[1, 2, 3], [5], [8, 9, 10]])
  assert.deepEqual(groups('1 - 3', 10), [[1, 2, 3]])
  assert.deepEqual(groups('01', 10), [[1]])
  assert.deepEqual(groups('2-2', 10), [[2]])
})

test('rejects empty, malformed, reversed, out-of-range, and overlapping pages', () => {
  assert.equal(message(''), 'Enter a page range.')
  assert.equal(message('   '), 'Enter a page range.')
  assert.equal(message('0'), 'Page 0 is outside this 24-page PDF.')
  assert.equal(message('-1'), 'Enter a valid page range.')
  assert.equal(message('3-1'), 'Page range 3-1 is invalid.')
  assert.equal(message('3 - 1'), 'Page range 3-1 is invalid.')
  assert.equal(message('abc'), 'Enter a valid page range.')
  assert.equal(message('1-'), 'Enter a valid page range.')
  assert.equal(message('1,,3'), 'Enter a valid page range.')
  assert.equal(message('1-3,'), 'Enter a valid page range.')
  assert.equal(message('1.5'), 'Enter a valid page range.')
  assert.equal(message('+1'), 'Enter a valid page range.')
  assert.equal(message('28'), 'Page 28 is outside this 24-page PDF.')
  assert.equal(message('1-3, 28'), 'Page 28 is outside this 24-page PDF.')
  assert.equal(message('1-3,3-5'), 'Page ranges overlap.')
  assert.equal(message('1-3, 2'), 'Page ranges overlap.')
  assert.equal(message('5,5'), 'Page ranges overlap.')
  assert.equal(message('1', 0), 'Enter a valid page range.')
})
