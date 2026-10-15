export function formatPopularity(value?: number | null): string {
  if (value == null || !Number.isSafeInteger(value) || value < 0) return '—'
  if (value >= 999_950) return `${Number((value / 1_000_000).toFixed(1))}M`
  if (value >= 1000) return `${Number((value / 1000).toFixed(1))}K`
  return String(value)
}
