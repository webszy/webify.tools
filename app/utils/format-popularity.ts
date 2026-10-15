/** Lifetime opens below this count read as a new tool instead of a number. */
const NEW_OPENS_LIMIT = 10

export function formatPopularity(value: number | null | undefined, newLabel: string): string {
  if (value == null || !Number.isSafeInteger(value) || value < 0) return '—'
  if (value < NEW_OPENS_LIMIT) return newLabel
  if (value >= 999_950) return `${Number((value / 1_000_000).toFixed(1))}M`
  if (value >= 1000) return `${Number((value / 1000).toFixed(1))}K`
  return String(value)
}
