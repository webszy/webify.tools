import { ProcessingError } from '../errors'

/** Upper bound shared by every frame sampler in this app. */
export const MAX_SAMPLE_COUNT = 100

/**
 * Last usable position in a video. Seeking to `duration` exactly is not
 * reliable in every browser, so stay a hair before the end.
 */
export function lastFrameTime(duration: number): number {
  return Math.max(0, duration - Math.min(0.001, duration / 1000))
}

/**
 * Evenly spaced sampling points, one per output frame.
 *
 * Each point is the midpoint of its slice, so a sheet never starts on a black
 * lead-in or ends on the final frame: `t[i] = duration × (i + 0.5) / count`.
 * The result is deterministic, ascending, and clamped away from the endpoint.
 */
export function calculateSampleTimes(duration: number, frameCount: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new ProcessingError('invalid-input', 'Unable to read the video duration. Try another video.')
  }
  if (!Number.isInteger(frameCount) || frameCount < 1 || frameCount > MAX_SAMPLE_COUNT) {
    throw new ProcessingError('invalid-input', `Choose a whole number of frames from 1 to ${MAX_SAMPLE_COUNT}.`)
  }
  const end = lastFrameTime(duration)
  return Array.from({ length: frameCount }, (_, index) => Math.min(end, duration * (index + 0.5) / frameCount))
}

/**
 * `HH:MM:SS`, always with hours, matching the contact sheet label style.
 * Fractions are floored: a frame sampled at 7.5s is labelled 00:00:07.
 */
export function formatSheetTimestamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  const total = Math.floor(safe)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const remainder = total % 60
  return [hours, minutes, remainder].map(value => String(value).padStart(2, '0')).join(':')
}
