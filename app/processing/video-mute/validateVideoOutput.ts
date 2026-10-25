import type { MuteFailureCode } from './errors'
import type { ProbeSummary } from './probeVideo'

/** Container rounding, edit lists, and variable frame rate can move the reported duration. */
export const DURATION_TOLERANCE_RATIO = 0.02
export const DURATION_TOLERANCE_FLOOR_SECONDS = 0.5

export function durationsMatch(source: number | undefined, output: number | undefined): boolean {
  if (source === undefined || output === undefined) return false
  const tolerance = Math.max(DURATION_TOLERANCE_FLOOR_SECONDS, Math.abs(source) * DURATION_TOLERANCE_RATIO)
  return Math.abs(source - output) <= tolerance
}

export interface OutputValidation {
  ok: boolean
  code?: MuteFailureCode
}

/**
 * Exit code 0 is not acceptance. The output must still contain the same video
 * stream properties and zero audio streams.
 */
export function validateMutedOutput(source: ProbeSummary, output: ProbeSummary): OutputValidation {
  if (output.audioCount !== 0) return { ok: false, code: 'output-has-audio' }
  if (output.subtitleCount !== 0 || output.dataCount !== 0) return { ok: false, code: 'output-invalid' }
  if (output.videoCount < 1) return { ok: false, code: 'output-invalid' }
  if (output.container !== source.container) return { ok: false, code: 'output-invalid' }
  if (output.codec !== source.codec) return { ok: false, code: 'output-invalid' }
  if (output.width !== source.width || output.height !== source.height) return { ok: false, code: 'output-invalid' }
  if (!durationsMatch(source.duration, output.duration)) return { ok: false, code: 'output-invalid' }
  return { ok: true }
}
