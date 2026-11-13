import { calculateAutoLayout } from './auto-layout'
import { calculateFixedGridLayout } from './fixed-grid'
import type { PrintLayoutImage, PrintLayoutOptions, PrintLayoutResult } from './types'

export type {
  PrintLayoutImage,
  PrintLayoutItem,
  PrintLayoutOptions,
  PrintLayoutPage,
  PrintLayoutResult,
  PrintLayoutRotation,
} from './types'

function validateImages(images: readonly PrintLayoutImage[]): void {
  if (!Array.isArray(images)) {
    throw new TypeError('images must be an array.')
  }
  const ids = new Set<string>()
  for (const [index, image] of images.entries()) {
    if (image === null || typeof image !== 'object' || Array.isArray(image)) {
      throw new TypeError(`images[${index}] must be an image object.`)
    }
    if (typeof image.id !== 'string' || !image.id.trim()) {
      throw new TypeError(`images[${index}].id must be a non-empty string.`)
    }
    if (ids.has(image.id)) {
      throw new RangeError('Image IDs must be unique.')
    }
    ids.add(image.id)
    if (!Number.isSafeInteger(image.widthPx) || image.widthPx <= 0) {
      throw new RangeError(`images[${index}].widthPx must be a positive safe integer.`)
    }
    if (!Number.isSafeInteger(image.heightPx) || image.heightPx <= 0) {
      throw new RangeError(`images[${index}].heightPx must be a positive safe integer.`)
    }
    if (![0, 90, 180, 270].includes(image.rotation)) {
      throw new RangeError(`images[${index}].rotation must be 0, 90, 180, or 270.`)
    }
  }
}

/**
 * Synchronous, deterministic grid or automatic layout in millimeters. Images keep
 * their aspect ratios and row-major order, without cropping or distortion.
 * User rotations are clockwise; upstream EXIF normalization is not repeated.
 *
 * Preview and PDF export must consume the same calculated pages. Geometry stays
 * in millimeters; Vue, image decoding, and PDF unit/origin conversion stay outside.
 * Empty inputs return zero pages in either mode.
 */
export function calculatePrintLayout(options: PrintLayoutOptions): PrintLayoutResult {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Print layout options must be an object.')
  }
  if (options.mode !== 'grid' && options.mode !== 'auto') {
    throw new RangeError('mode must be "grid" or "auto".')
  }
  validateImages(options.images)
  if (!Number.isFinite(options.gapMm) || options.gapMm < 0) {
    throw new RangeError('gapMm must be a finite, non-negative number.')
  }
  return options.mode === 'auto' ? calculateAutoLayout(options) : calculateFixedGridLayout(options)
}
