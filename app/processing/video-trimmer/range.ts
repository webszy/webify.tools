/** All editing state is expressed in integer milliseconds. */
export type SelectionMode = 'free' | 'fixed'
export type TrimAction = 'keep' | 'remove'
export type TrimMode = 'fast' | 'precise'
export interface TimeRange { start: number, end: number }
export const MAX_TIME_MS = 100 * 60 * 60 * 1000 - 1
export const DURATION_PRESETS = [5000, 10000, 15000, 30000, 60000] as const

export function validTime(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_TIME_MS
}

export function validRange(range: TimeRange, duration: number): boolean {
  return validTime(duration) && validTime(range.start) && validTime(range.end)
    && range.start < range.end && range.end <= duration
}

export function formatTime(ms: number): string {
  const value = Math.round(Math.max(0, Math.min(MAX_TIME_MS, Number.isFinite(ms) ? ms : 0)))
  const hours = Math.floor(value / 3600000)
  const minutes = Math.floor(value / 60000) % 60
  const seconds = Math.floor(value / 1000) % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(value % 1000).padStart(3, '0')}`
}

export function parseTime(text: string): number | undefined {
  const match = /^(\d{2}):([0-5]\d):([0-5]\d)\.(\d{3})$/.exec(text.trim())
  if (!match) return undefined
  const value = Number(match[1]) * 3600000 + Number(match[2]) * 60000 + Number(match[3]) * 1000 + Number(match[4])
  return validTime(value) ? value : undefined
}

export function seconds(ms: number): string {
  if (!validTime(ms)) throw new RangeError('invalid-time')
  return (ms / 1000).toFixed(3)
}

export function moveWindow(range: TimeRange, start: number, duration: number): TimeRange {
  if (!validRange(range, duration) || !Number.isFinite(start)) return range
  const length = range.end - range.start
  const next = Math.round(Math.max(0, Math.min(duration - length, start)))
  return { start: next, end: next + length }
}

export function fixedWindow(start: number, length: number, duration: number): TimeRange | undefined {
  if (!validTime(start) || !validTime(length) || !length || length > duration || !validTime(duration)) return undefined
  const next = Math.min(start, duration - length)
  return { start: next, end: next + length }
}

export function retainedSegments(range: TimeRange, duration: number, action: TrimAction): TimeRange[] {
  if (!validRange(range, duration)) return []
  if (action === 'keep') return [{ ...range }]
  if (action !== 'remove') return []
  return [{ start: 0, end: range.start }, { start: range.end, end: duration }].filter(segment => segment.end > segment.start)
}

export function segmentsDuration(segments: readonly TimeRange[]): number {
  return segments.reduce((total, segment) => total + segment.end - segment.start, 0)
}

/** The original-player preview and export share the same retained segments. */
export function previewPosition(time: number, segments: readonly TimeRange[]): { seek?: number, stop: boolean } {
  for (const segment of segments) {
    if (time < segment.start) return { seek: segment.start, stop: false }
    if (time < segment.end) return { stop: false }
  }
  return { stop: true }
}
