import { ProcessingError } from '../errors'
import { centeredAspectCrop, fullCrop, outputCrop, type CropBounds, type CropRect } from '../image-crop/geometry'
import { ThumbnailError } from './errors'
import type { ThumbnailAspect, ThumbnailSize } from './types'

/** The fixed ratios offered by the UI. `original` keeps the frame ratio. */
export const THUMBNAIL_RATIOS = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1 } as const

/** Conservative v0 raster limits: one frame, one cover, no tiling. */
export const MAX_OUTPUT_EDGE = 4096
export const MAX_OUTPUT_PIXELS = 16_000_000

/** Tolerance for float geometry produced by the centred crop. */
const EPSILON = 0.001

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

/** Source frame pixels. Anything else is not a usable frame. */
export function sourceBounds(width: number, height: number): CropBounds {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new ProcessingError('invalid-input', 'Unable to read the size of this video frame.')
  }
  return { width, height }
}

export function aspectFor(choice: ThumbnailAspect, bounds: CropBounds): number {
  return choice === 'original' ? bounds.width / bounds.height : THUMBNAIL_RATIOS[choice]
}

/**
 * Largest window with the chosen ratio, centred on the frame.
 * `original` keeps the whole frame and therefore cannot be moved.
 */
export function initialCrop(bounds: CropBounds, aspect: ThumbnailAspect): CropRect {
  return aspect === 'original' ? fullCrop(bounds) : centeredAspectCrop(bounds, THUMBNAIL_RATIOS[aspect])
}

/**
 * Move the window by a pointer delta expressed in source pixels.
 *
 * The user drags the picture, not the frame, so the window travels the opposite
 * way. The result is clamped to the frame, which is what keeps blank edges out.
 */
export function dragCrop(start: CropRect, deltaX: number, deltaY: number, bounds: CropBounds): CropRect {
  const dx = Number.isFinite(deltaX) ? deltaX : 0
  const dy = Number.isFinite(deltaY) ? deltaY : 0
  return {
    x: clamp(start.x - dx, 0, Math.max(0, bounds.width - start.width)),
    y: clamp(start.y - dy, 0, Math.max(0, bounds.height - start.height)),
    width: start.width,
    height: start.height,
  }
}

/** Throws instead of silently clamping a broken rectangle into a wrong image. */
export function assertCrop(rect: CropRect, bounds: CropBounds): CropRect {
  const values = [rect.x, rect.y, rect.width, rect.height]
  if (!values.every(Number.isFinite) || rect.width <= 0 || rect.height <= 0) {
    throw new ThumbnailError('crop', 'The crop area is invalid.')
  }
  if (rect.x < -EPSILON || rect.y < -EPSILON
    || rect.x + rect.width > bounds.width + EPSILON
    || rect.y + rect.height > bounds.height + EPSILON) {
    throw new ThumbnailError('crop', 'The crop area is outside the video frame.')
  }
  return rect
}

/**
 * Integer source pixels. The preview canvas and the exported canvas both draw
 * from this exact rectangle, so they cannot drift apart.
 */
export function exportRect(rect: CropRect, bounds: CropBounds): CropRect {
  return outputCrop(assertCrop(rect, bounds), bounds)
}

/**
 * Final pixel size for an export rectangle.
 *
 * The crop is already inside the frame, so this never upscales; it only scales
 * down to stay inside the canvas limits, and it keeps the aspect ratio by using
 * one factor for both axes.
 */
export function thumbnailOutputSize(rect: CropRect): ThumbnailSize {
  let width = Math.max(1, Math.round(rect.width))
  let height = Math.max(1, Math.round(rect.height))
  const scale = Math.min(
    1,
    MAX_OUTPUT_EDGE / width,
    MAX_OUTPUT_EDGE / height,
    Math.sqrt(MAX_OUTPUT_PIXELS / (width * height)),
  )
  if (scale < 1) {
    width = Math.max(1, Math.floor(width * scale))
    height = Math.max(1, Math.floor(height * scale))
  }
  return { width, height }
}

/** `true` when the frame is larger than the export limits and gets scaled down. */
export function outputIsScaled(rect: CropRect): boolean {
  const size = thumbnailOutputSize(rect)
  return size.width !== Math.round(rect.width) || size.height !== Math.round(rect.height)
}
