export function formatPopularity(value: number): string {
  const count = Number.isFinite(value) ? Math.max(0, value) : 0
  if (count >= 999_950) return `${(count / 1_000_000).toFixed(1)}M`
  if (count >= 999.95) return `${(count / 1_000).toFixed(1)}K`
  return count.toFixed(1)
}
