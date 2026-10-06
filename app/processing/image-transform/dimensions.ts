export function positiveInteger(value: string): number | null {
  if (!value.trim()) return null
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

export function proportionalDimension(value: number, ratio: number): number | null {
  const next = Math.max(1, Math.round(value * ratio))
  return Number.isSafeInteger(next) && Number.isFinite(next) ? next : null
}
