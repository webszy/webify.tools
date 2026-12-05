import { MAX_QUALITY, MAX_QUALITY_PROBES, MIN_QUALITY } from './constants'

export interface QualitySample {
  quality: number
  bytes: number
}

export interface QualitySearchOptions {
  minQuality?: number
  maxQuality?: number
  maxProbes?: number
}

/**
 * Pick the next integer quality to encode.
 * Anchors cover the range first so a non-monotonic pocket is not skipped.
 * The caller must keep every measured size; this function only chooses samples.
 */
export function nextQualityProbe(
  samples: readonly QualitySample[],
  targetBytes: number,
  options: QualitySearchOptions = {},
): number | null {
  const minQuality = options.minQuality ?? MIN_QUALITY
  const maxQuality = options.maxQuality ?? MAX_QUALITY
  const maxProbes = options.maxProbes ?? MAX_QUALITY_PROBES
  if (samples.length >= maxProbes) return null
  const probed = new Set(samples.map(sample => sample.quality))
  if (!probed.has(maxQuality)) return maxQuality
  const bestAtCeiling = samples.find(sample => sample.quality === maxQuality)
  if (bestAtCeiling && bestAtCeiling.bytes <= targetBytes) return null

  const anchors = [70, minQuality, 85, 55].filter(quality => quality >= minQuality && quality <= maxQuality && quality !== maxQuality)
  for (const quality of anchors) {
    if (!probed.has(quality)) return quality
  }

  const meeting = samples.filter(sample => sample.bytes <= targetBytes)
  if (meeting.length) {
    const best = Math.max(...meeting.map(sample => sample.quality))
    const ceiling = Math.min(...samples.filter(sample => sample.quality > best && sample.bytes > targetBytes).map(sample => sample.quality), maxQuality + 1)
    if (ceiling - best > 1) {
      const mid = Math.round((best + ceiling) / 2)
      if (!probed.has(mid)) return mid
    }
  }
  return largestGap(probed, minQuality, maxQuality)
}

function largestGap(probed: ReadonlySet<number>, minQuality: number, maxQuality: number): number | null {
  const points = [...probed].filter(quality => quality >= minQuality && quality <= maxQuality).sort((left, right) => left - right)
  let choice: number | null = null
  let widest = 1
  for (let index = 0; index < points.length - 1; index++) {
    const left = points[index]!
    const right = points[index + 1]!
    if (right - left <= widest) continue
    const mid = Math.round((left + right) / 2)
    if (probed.has(mid)) continue
    choice = mid
    widest = right - left
  }
  return choice
}

export interface SizeCandidate {
  bytes: number
  width: number
  height: number
  quality: number | null
}

/** Largest image that fits, then the higher quality, then the closer size from below. */
export function selectMeeting(candidates: readonly SizeCandidate[], targetBytes: number): SizeCandidate | null {
  return candidates
    .filter(candidate => candidate.bytes > 0 && candidate.bytes <= targetBytes)
    .sort((left, right) => {
      const area = right.width * right.height - left.width * left.height
      if (area) return area
      const quality = (right.quality ?? MAX_QUALITY + 1) - (left.quality ?? MAX_QUALITY + 1)
      if (quality) return quality
      return right.bytes - left.bytes
    })[0] ?? null
}

export function selectSmallest(candidates: readonly SizeCandidate[]): SizeCandidate | null {
  return [...candidates].filter(candidate => candidate.bytes > 0).sort((left, right) => left.bytes - right.bytes || right.width * right.height - left.width * left.height)[0] ?? null
}
