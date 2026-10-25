import { ProcessingError } from '../errors'
import { lastFrameTime } from '../video-frames/sampling'
import type { FrameSelection } from './types'

export const MAX_FRAMES = 100
export const MIN_INTERVAL = 0.1

// Shared with the contact sheet sampler; re-exported so existing imports hold.
export { lastFrameTime }

export function generateFrameTimestamps(duration: number, selection: FrameSelection): number[] {
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new ProcessingError('invalid-input', 'Unable to read the video duration. Try another video.')
  }
  const end = lastFrameTime(duration)
  if (selection.mode === 'interval') {
    const interval = selection.intervalSeconds
    if (!Number.isFinite(interval) || interval < MIN_INTERVAL) {
      throw new ProcessingError('invalid-input', 'Choose an interval of at least 0.1 seconds.')
    }
    // Generate by multiplication, not repeated addition; never allocate an unbounded array.
    const count = Math.floor(end / interval) + 1
    if (count > MAX_FRAMES) {
      throw new ProcessingError('invalid-input', 'This setting would create more than 100 frames. Choose a larger interval.')
    }
    return Array.from({ length: count }, (_, index) => index * interval)
  }
  if (selection.mode !== 'count' || !Number.isInteger(selection.frameCount) || selection.frameCount < 1 || selection.frameCount > MAX_FRAMES) {
    throw new ProcessingError('invalid-input', 'Choose a whole number of frames from 1 to 100.')
  }
  const count = selection.frameCount
  return count === 1 ? [duration / 2] : Array.from({ length: count }, (_, index) => end * (index / (count - 1)))
}

export function formatTimestamp(seconds: number): string {
  const total = Math.round(Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 1000)
  const ms = String(total % 1000).padStart(3, '0')
  const s = String(Math.floor(total / 1000) % 60).padStart(2, '0')
  const m = String(Math.floor(total / 60000) % 60).padStart(2, '0')
  const hours = Math.floor(total / 3600000)
  return `${hours ? `${String(hours).padStart(2, '0')}:` : ''}${m}:${s}.${ms}`
}

export function frameFilename(index: number, timestamp: number): string {
  const parts = formatTimestamp(timestamp).split(':')
  const seconds = parts.pop()!.replace('.', 's')
  const minutes = parts.pop()!
  const hours = parts.length ? `${parts[0]}h` : ''
  return `frame-${String(index + 1).padStart(3, '0')}-${hours}${minutes}m${seconds}.jpg`
}
