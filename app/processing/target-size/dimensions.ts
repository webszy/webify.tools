import { ProcessingError } from '../errors'
import { MAX_DIMENSION, MAX_PIXELS, MIN_EDGE, RESIZE_SCALES } from './constants'

export function assertEncodableDimensions(width: number, height: number): void {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) {
    throw new ProcessingError('invalid-input', 'Unable to read this image.')
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION || width * height > MAX_PIXELS) {
    throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
  }
}

export interface ResizeCandidate {
  width: number
  height: number
  scale: number
}

/** Smaller sizes only, largest first, with the source aspect ratio preserved. */
export function resizeCandidates(width: number, height: number, minEdge = MIN_EDGE): ResizeCandidate[] {
  const candidates: ResizeCandidate[] = []
  for (const scale of RESIZE_SCALES) {
    const nextWidth = Math.min(width, Math.max(1, Math.round(width * scale)))
    const nextHeight = Math.min(height, Math.max(1, Math.round(height * scale)))
    if (nextWidth >= width && nextHeight >= height) continue
    if (nextWidth < minEdge || nextHeight < minEdge) continue
    if (candidates.some(candidate => candidate.width === nextWidth && candidate.height === nextHeight)) continue
    candidates.push({ width: nextWidth, height: nextHeight, scale })
  }
  return candidates
}
