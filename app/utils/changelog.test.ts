import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { changelogEntries, type ChangelogEntry } from '../data/changelog'
import { tokenRecords, type TokenRecord } from '../data/token-usage'
import { calendarDateKey, calendarDays, changelogDateKey, isCalendarDateKey, resolveCalendarSelection, shiftCalendarMonth } from './calendar'
import { formatCompactTokens, summarizeChangelog, validateTokenRecord } from './changelog'
import { isIndexablePublicPath } from './public-paths'

const makeEntry = (id: string, date = '2024-02-29'): ChangelogEntry => ({
  id, date, title: `Update ${id}`, url: `/image-tools/${id}`, type: 'new',
})
const makeRecord = (id: string, entryIds: string[], tokens: TokenRecord['tokens']): TokenRecord => ({
  id, entryIds, tokens, agent: 'Fixture', source: 'Unit test',
})

test('calendar handles weekdays, leap days, year boundaries and UTC date keys', () => {
  assert.equal(calendarDays('2024-02').indexOf('2024-02-01'), 4)
  assert.equal(calendarDays('2024-02').filter(Boolean).length, 29)
  assert.equal(calendarDays('2025-02').filter(Boolean).length, 28)
  assert.equal(calendarDays('2026-08').length, 42)
  assert.equal(shiftCalendarMonth('2025-01', -1), '2024-12')
  assert.equal(shiftCalendarMonth('2024-12', 1), '2025-01')
  assert.equal(shiftCalendarMonth('0001-01', -1), null)
  assert.equal(isCalendarDateKey('2025-02-29'), false)
  assert.equal(isCalendarDateKey('2024-02-29'), true)
  assert.equal(isCalendarDateKey('2024-2-01'), false)
  assert.equal(calendarDateKey(new Date('2024-03-01T23:30:00-08:00')), '2024-03-02')
  assert.equal(calendarDateKey(new Date('2024-03-03T01:30:00+14:00')), '2024-03-02')
})

test('the public changelog rolls over at Beijing midnight, including across years', () => {
  assert.equal(changelogDateKey(new Date('2026-12-06T15:59:59.999Z')), '2026-12-06')
  assert.equal(changelogDateKey(new Date('2026-12-06T16:00:00.000Z')), '2026-12-07')
  assert.equal(changelogDateKey(new Date('2026-12-31T16:00:00.000Z')), '2027-01-01')
})

test('selection defaults to the current month and its latest release, and ignores future months', () => {
  const dates = ['2024-02-20', '2024-03-07', '2024-03-03']
  const today = '2024-03-10'
  assert.deepEqual(resolveCalendarSelection(today, undefined, undefined, dates), { month: '2024-03', date: '2024-03-07' })
  assert.deepEqual(resolveCalendarSelection(today, '2024-04', '2024-04-01', dates), { month: '2024-03', date: '2024-03-07' })
  assert.deepEqual(resolveCalendarSelection(today, '2024-01', undefined, dates), { month: '2024-01', date: '2024-01-01' })
  assert.deepEqual(resolveCalendarSelection(today, undefined, '2024-02-29', dates), { month: '2024-02', date: '2024-02-29' })
  assert.deepEqual(resolveCalendarSelection(today, ['2024-13'], '2024-02-31', []), { month: '2024-03', date: today })
})

test('a shared task counts once and separate tasks for one update accumulate', () => {
  const date = '2024-02-29'
  const entries = ['first', 'second', 'third'].map(id => makeEntry(id, date))
  const records = [
    makeRecord('shared', ['first', 'second', 'third'], { input: 120_000, output: 30_000, cached: 20_000 }),
    makeRecord('follow-up', ['first'], { input: 500, output: 100, cached: 200 }),
  ]
  const summary = summarizeChangelog(entries, records)
  const day = summary.days.get(date)
  assert.deepEqual(summary.totals, { input: 120_500, output: 30_100, cached: 20_200, total: 150_600, uncachedInput: 100_300 })
  assert.deepEqual(day?.totals, summary.totals)
  assert.equal(summary.totalUpdates, 3)
  assert.equal(summary.days.size, 1)
  assert.equal(day?.hasSharedUsage, true)
  assert.equal(summary.incomplete, false)
})

test('development settings follow linked updates and only identical settings collapse', () => {
  const entries = ['first', 'second', 'legacy'].map(id => makeEntry(id))
  const usage = { input: 10, output: 2, cached: 4 }
  const shared = { ...makeRecord('shared', ['first', 'second'], usage), model: 'model-a', reasoningEffort: 'ultra' }
  const followUp = { ...shared, id: 'follow-up', entryIds: ['first'] }
  const changed = { ...followUp, id: 'changed', reasoningEffort: 'medium' }
  const other = { ...makeRecord('other', ['second'], null), model: 'model-b' }
  const summary = summarizeChangelog(entries, [shared, followUp, changed, other, makeRecord('legacy', ['legacy'], usage)])
  assert.deepEqual(summary.modelsByEntry.get('first'), [shared, changed])
  assert.deepEqual(summary.modelsByEntry.get('second'), [shared, other])
  assert.equal(summary.modelsByEntry.has('legacy'), false)
  assert.equal(summary.totals?.total, 48)
})

test('a known subtotal marks only its own day and the overall total as incomplete', () => {
  const entries = [makeEntry('one'), makeEntry('two', '2024-03-01')]
  const usage = { input: 10, output: 2, cached: 4 }
  const partial = { ...makeRecord('partial', ['one'], usage), incomplete: true }
  const summary = summarizeChangelog(entries, [partial, makeRecord('complete', ['two'], usage)])
  assert.equal(summary.days.get('2024-02-29')?.totals?.total, 12)
  assert.equal(summary.days.get('2024-02-29')?.incomplete, true)
  assert.equal(summary.days.get('2024-03-01')?.incomplete, false)
  assert.equal(summary.totals?.total, 24)
  assert.equal(summary.incomplete, true)
})

test('unknown cache leaves totals reliable while unavailable token data stays missing', () => {
  const first = makeEntry('one')
  const entries = [first, makeEntry('two')]
  const known = makeRecord('known', ['one'], { input: 120_000, output: 30_000, cached: null })
  const unavailable = makeRecord('unavailable', ['two'], null)
  const withoutRecord = summarizeChangelog(entries, [])
  const partial = summarizeChangelog(entries, [known, unavailable])
  assert.equal(withoutRecord.totals, null)
  assert.equal(withoutRecord.incomplete, true)
  assert.equal(summarizeChangelog(entries, [unavailable]).totals, null)
  assert.deepEqual(partial.totals, { input: 120_000, output: 30_000, cached: null, total: 150_000, uncachedInput: null })
  assert.equal(partial.days.get(first.date)?.incomplete, true)
  assert.equal(summarizeChangelog([first], [known]).incomplete, false)
  assert.equal(summarizeChangelog([first], [makeRecord('zero', ['one'], { input: 0, output: 0, cached: 0 })]).totals?.total, 0)
})

test('cross-date usage marks each affected release without allocating its tokens', () => {
  const today = '2024-02-29'
  const later = '2024-03-01'
  const entries = [makeEntry('first', today), makeEntry('second', later)]
  const records = [
    makeRecord('cross-release', ['first', 'second'], { input: 500, output: 100, cached: 200 }),
    makeRecord('same-day', ['first'], { input: 20, output: 5, cached: null }),
  ]
  const summary = summarizeChangelog(entries, records)
  assert.equal(summary.days.get(today)?.totals?.total, 25)
  assert.equal(summary.days.get(later)?.totals, null)
  assert.equal(summary.totals?.total, 25)
  for (const day of summary.days.values()) {
    assert.equal(day.incomplete, true)
    assert.equal(day.unassigned, true)
  }
  assert.equal(summary.incomplete, true)
})

test('identifiers, references and numeric values fail validation when invalid', () => {
  const entry = makeEntry('one')
  const entries = [entry]
  const record = makeRecord('task', ['one'], { input: 10, output: 5, cached: 4 })
  assert.throws(() => summarizeChangelog([...entries, ...entries], []), /Duplicate changelog update/)
  assert.throws(() => summarizeChangelog([...entries, { ...entry, id: 'copied' }], []), /Duplicate changelog update/)
  assert.throws(() => summarizeChangelog([{ ...entry, url: '//example.com' }], []), /Invalid changelog update/)
  assert.throws(() => summarizeChangelog(entries, [record, record]), /Duplicate token record/)
  assert.throws(() => summarizeChangelog(entries, [{ ...record, entryIds: ['missing'] }]), /Unknown changelog update/)
  assert.throws(() => validateTokenRecord({ ...record, entryIds: ['one', 'one'] }), /distinct updates/)
  assert.throws(() => validateTokenRecord({ ...record, entryIds: [] }), /distinct updates/)
  assert.throws(() => validateTokenRecord({ ...record, model: ' ' }), /Invalid model/)
  assert.throws(() => validateTokenRecord({ ...record, reasoningEffort: '' }), /Invalid reasoningEffort/)
  for (const usage of [
    { input: -1, output: 5, cached: null },
    { input: 10, output: 1.5, cached: null },
    { input: 10, output: 5, cached: 11 },
    { input: 10, output: 5, cached: -1 },
    { input: 10, output: 5, cached: 0.5 },
    { input: Number.MAX_SAFE_INTEGER, output: 1, cached: null },
  ]) assert.throws(() => validateTokenRecord({ ...record, tokens: usage }), /Invalid token usage/)
})

test('compact token formatting is deterministic', () => {
  assert.deepEqual([850, 12_500, 2_450_000, 5_000_000].map(formatCompactTokens), ['850', '12.5K', '2.45M', '5M'])
})

test('published releases have registered links and pending IDs stay separate', () => {
  const summary = summarizeChangelog(changelogEntries, tokenRecords)
  assert.equal(summary.totalUpdates, changelogEntries.length)
  const today = changelogDateKey(new Date())
  for (const entry of changelogEntries) {
    assert.ok(isIndexablePublicPath(entry.url), entry.url)
    assert.ok(entry.date <= today, entry.id)
  }
  const pending = JSON.parse(readFileSync(new URL('../../docs/changelog-pending.json', import.meta.url), 'utf8')) as {
    entries: (Omit<ChangelogEntry, 'date'> & { date: null })[]
    tokenRecords: TokenRecord[]
  }
  const entryIds = new Set(changelogEntries.map(entry => entry.id))
  for (const entry of pending.entries) {
    assert.equal(entry.date, null, entry.id)
    assert.ok(!entryIds.has(entry.id), `Duplicate pending entry ${entry.id}`)
    entryIds.add(entry.id)
  }
  const recordIds = new Set(tokenRecords.map(record => record.id))
  for (const record of pending.tokenRecords) {
    validateTokenRecord(record)
    assert.ok(!recordIds.has(record.id), `Duplicate pending record ${record.id}`)
    recordIds.add(record.id)
    for (const id of record.entryIds) assert.ok(entryIds.has(id), `Unknown pending reference ${id}`)
  }
})
