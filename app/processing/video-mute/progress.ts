/**
 * Stream copy often emits no progress, and a reported 1 means the encoder
 * finished rather than that the output has been checked. Percentages stay
 * in 1..99 until the caller finishes validation.
 */
export function displayPercent(ratio: number | undefined): number | undefined {
  if (ratio === undefined || !Number.isFinite(ratio) || ratio <= 0 || ratio >= 1) return undefined
  return Math.min(99, Math.max(1, Math.round(ratio * 100)))
}
