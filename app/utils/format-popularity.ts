export function formatPopularity(value?: number | null): string {
  if (value == null || !Number.isFinite(value) || value < 0) return '-'
  const count = value
  if (count >= 999_950) return `${(count / 1_000_000).toFixed(1)}M`
  if (count >= 999.95) return `${(count / 1_000).toFixed(1)}K`
  return count.toFixed(1)
}
