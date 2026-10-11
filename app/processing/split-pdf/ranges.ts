import { ProcessingError } from '../errors'
import { PDF_UNREADABLE_MESSAGE } from '../pdf/info'

export type PageRangeParse =
  | { ok: true, groups: number[][] }
  | { ok: false, message: string }

const INVALID_RANGE = 'Enter a valid page range.'

function outside(page: number | string, pageCount: number): PageRangeParse {
  return { ok: false, message: `Page ${page} is outside this ${pageCount}-page PDF.` }
}

function parseToken(raw: string, pageCount: number): number | PageRangeParse {
  if (raw.length > 7) return outside(raw, pageCount)
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 1 || value > pageCount) return outside(value, pageCount)
  return value
}

/**
 * Parse custom split groups. Page numbers are 1-based and stay in the order written.
 * Overlapping or repeated pages are rejected.
 */
export function parsePageRanges(input: string, pageCount: number): PageRangeParse {
  if (!Number.isInteger(pageCount) || pageCount < 1) return { ok: false, message: INVALID_RANGE }
  const trimmed = input.trim()
  if (!trimmed) return { ok: false, message: 'Enter a page range.' }
  const groups: number[][] = []
  const seen = new Set<number>()
  for (const part of trimmed.split(',')) {
    const token = part.trim()
    if (!token) return { ok: false, message: INVALID_RANGE }
    const match = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(token)
    if (!match?.[1]) return { ok: false, message: INVALID_RANGE }
    const start = parseToken(match[1], pageCount)
    if (typeof start !== 'number') return start
    const end = match[2] === undefined ? start : parseToken(match[2], pageCount)
    if (typeof end !== 'number') return end
    if (start > end) return { ok: false, message: `Page range ${start}-${end} is invalid.` }
    const group: number[] = []
    for (let page = start; page <= end; page++) {
      if (seen.has(page)) return { ok: false, message: 'Page ranges overlap.' }
      seen.add(page)
      group.push(page)
    }
    groups.push(group)
  }
  return { ok: true, groups }
}

export function everyPageGroups(pageCount: number): number[][] {
  if (!Number.isInteger(pageCount) || pageCount < 1) return []
  return Array.from({ length: pageCount }, (_, index) => [index + 1])
}

export function assertPageGroups(groups: readonly (readonly number[])[], pageCount: number): void {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new ProcessingError('invalid-input', PDF_UNREADABLE_MESSAGE)
  }
  if (!groups.length) throw new ProcessingError('invalid-input', 'Enter a page range.')
  const seen = new Set<number>()
  for (const group of groups) {
    if (!group.length) throw new ProcessingError('invalid-input', INVALID_RANGE)
    for (const page of group) {
      if (!Number.isInteger(page) || page < 1 || page > pageCount) {
        throw new ProcessingError('invalid-input', `Page ${page} is outside this ${pageCount}-page PDF.`)
      }
      if (seen.has(page)) throw new ProcessingError('invalid-input', 'Page ranges overlap.')
      seen.add(page)
    }
  }
}
