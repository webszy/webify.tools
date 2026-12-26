import type { ChangelogEntry } from '../data/changelog'
import type { TokenRecord, TokenUsage } from '../data/token-usage'
import { isCalendarDateKey } from './calendar'

export interface TokenTotals extends TokenUsage {
  total: number
  uncachedInput: number | null
}

interface ChangelogDay {
  entries: ChangelogEntry[]
  totals: TokenTotals | null
  incomplete: boolean
  unassigned: boolean
  hasSharedUsage: boolean
}

export function validateTokenRecord(record: TokenRecord) {
  if (!record.id.trim() || !record.agent.trim() || !record.source.trim()) {
    throw new Error('Token records require a stable ID, agent and source')
  }
  for (const field of ['model', 'reasoningEffort'] as const) {
    const value = record[field]
    if (value !== undefined && (typeof value !== 'string' || !value.trim())) {
      throw new Error(`Invalid ${field} for ${record.id}`)
    }
  }
  if (record.incomplete !== undefined && typeof record.incomplete !== 'boolean') {
    throw new Error(`Invalid incomplete flag for ${record.id}`)
  }
  if (!record.entryIds.length || new Set(record.entryIds).size !== record.entryIds.length) {
    throw new Error(`Token record ${record.id} must reference distinct updates`)
  }
  const usage = record.tokens
  if (usage === null) return
  const counts = usage.cached === null ? [usage.input, usage.output] : [usage.input, usage.output, usage.cached]
  if (!counts.every(count => Number.isSafeInteger(count) && count >= 0)
    || !Number.isSafeInteger(usage.input + usage.output)
    || (usage.cached !== null && usage.cached > usage.input)) {
    throw new Error(`Invalid token usage for ${record.id}`)
  }
}

function addTokenUsage(previous: TokenTotals | null, usage: TokenUsage): TokenTotals {
  const input = (previous?.input ?? 0) + usage.input
  const output = (previous?.output ?? 0) + usage.output
  const cached = previous?.cached === null || usage.cached === null ? null : (previous?.cached ?? 0) + usage.cached
  const total = input + output
  if (!Number.isSafeInteger(total)) throw new Error('Changelog token total exceeds a safe integer')
  return { input, output, cached, total, uncachedInput: cached === null ? null : input - cached }
}

export function summarizeChangelog(entries: readonly ChangelogEntry[], records: readonly TokenRecord[]) {
  const days = new Map<string, ChangelogDay>()
  const dateById = new Map<string, string>()
  const entryKeys = new Set<string>()
  for (const entry of entries) {
    const { id, date, title, url, type } = entry
    if (!id.trim() || !title.trim() || !isCalendarDateKey(date) || !['new', 'improved', 'fixed'].includes(type)
      || !/^\/(?!\/)[^\\\s]*$/.test(url)) {
      throw new Error(`Invalid changelog update ${id}`)
    }
    const key = JSON.stringify([date, title.trim(), url, type])
    if (dateById.has(id) || entryKeys.has(key)) throw new Error(`Duplicate changelog update ${id}`)
    dateById.set(id, date)
    entryKeys.add(key)
    const day = days.get(date) ?? { entries: [], totals: null, incomplete: false, unassigned: false, hasSharedUsage: false }
    day.entries.push(entry)
    days.set(date, day)
  }

  const recordIds = new Set<string>()
  const coveredEntries = new Set<string>()
  const modelsByEntry = new Map<string, TokenRecord[]>()
  let totals: TokenTotals | null = null
  for (const record of records) {
    validateTokenRecord(record)
    if (recordIds.has(record.id)) throw new Error(`Duplicate token record ${record.id}`)
    recordIds.add(record.id)
    const linkedDates = new Set<string>()
    for (const id of record.entryIds) {
      const date = dateById.get(id)
      if (!date) throw new Error(`Unknown changelog update ${id} in token record ${record.id}`)
      linkedDates.add(date)
      if (record.model || record.reasoningEffort) {
        const models = modelsByEntry.get(id) ?? []
        if (!models.some(item => item.model === record.model && item.reasoningEffort === record.reasoningEffort)) {
          models.push(record)
          modelsByEntry.set(id, models)
        }
      }
    }
    const unassigned = linkedDates.size > 1
    for (const date of linkedDates) {
      const day = days.get(date)!
      if (unassigned || !record.tokens) {
        day.unassigned ||= unassigned
        day.incomplete = true
        continue
      }
      day.totals = addTokenUsage(day.totals, record.tokens)
      day.incomplete ||= record.incomplete === true
      totals = addTokenUsage(totals, record.tokens)
      day.hasSharedUsage ||= record.entryIds.length > 1
      for (const id of record.entryIds) coveredEntries.add(id)
    }
  }
  for (const day of days.values()) {
    day.incomplete ||= day.entries.some(entry => !coveredEntries.has(entry.id))
  }
  return {
    days,
    modelsByEntry,
    totalUpdates: entries.length,
    totals,
    incomplete: [...days.values()].some(day => day.incomplete),
  }
}

export function formatCompactTokens(value: number): string {
  for (const [scale, suffix] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const) {
    if (value >= scale) return `${Number((value / scale).toFixed(2))}${suffix}`
  }
  return String(value)
}
