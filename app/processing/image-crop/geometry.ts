import { MIN_CROP_EDGE } from './constraints'

export interface CropRect {
  x: number
  y: number
  width: number
  height: number
}

export interface CropBounds {
  width: number
  height: number
}

export type CropHandle = 'move' | 'n' | 'e' | 's' | 'w' | 'nw' | 'ne' | 'se' | 'sw'

export const cropHandles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const satisfies readonly CropHandle[]

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function minimumCropEdge(bounds: CropBounds) {
  if (bounds.width < 1 || bounds.height < 1) return 1
  return Math.min(MIN_CROP_EDGE, bounds.width, bounds.height)
}

export function fullCrop(bounds: CropBounds): CropRect {
  return { x: 0, y: 0, width: bounds.width, height: bounds.height }
}

/** Largest centered rectangle with `width / height === aspect`. */
export function centeredAspectCrop(bounds: CropBounds, aspect: number): CropRect {
  let width = bounds.width
  let height = width / aspect
  if (height > bounds.height) {
    height = bounds.height
    width = height * aspect
  }
  return {
    x: (bounds.width - width) / 2,
    y: (bounds.height - height) / 2,
    width,
    height,
  }
}

export function initialCrop(bounds: CropBounds, aspect: number | null): CropRect {
  return aspect ? centeredAspectCrop(bounds, aspect) : fullCrop(bounds)
}

function aspectLimits(bounds: CropBounds, aspect: number, minEdge: number) {
  const max = centeredAspectCrop(bounds, aspect)
  let minWidth = minEdge
  let minHeight = minWidth / aspect
  if (minHeight < minEdge) {
    minHeight = minEdge
    minWidth = minHeight * aspect
  }
  if (minWidth > max.width || minHeight > max.height) {
    return { minWidth: max.width, minHeight: max.height, maxWidth: max.width, maxHeight: max.height }
  }
  return { minWidth, minHeight, maxWidth: max.width, maxHeight: max.height }
}

function placeAspect(origin: CropRect, handle: CropHandle, width: number, height: number, bounds: CropBounds): CropRect {
  const west = handle === 'w' || handle === 'nw' || handle === 'sw'
  const east = handle === 'e' || handle === 'ne' || handle === 'se'
  const north = handle === 'n' || handle === 'nw' || handle === 'ne'
  const south = handle === 's' || handle === 'se' || handle === 'sw'
  let x = west ? origin.x + origin.width - width : east ? origin.x : origin.x + (origin.width - width) / 2
  let y = north ? origin.y + origin.height - height : south ? origin.y : origin.y + (origin.height - height) / 2
  x = clamp(x, 0, Math.max(0, bounds.width - width))
  y = clamp(y, 0, Math.max(0, bounds.height - height))
  return { x, y, width, height }
}

function resizeAspect(origin: CropRect, handle: CropHandle, dx: number, dy: number, bounds: CropBounds, aspect: number): CropRect {
  const limits = aspectLimits(bounds, aspect, minimumCropEdge(bounds))
  const west = handle === 'w' || handle === 'nw' || handle === 'sw'
  const east = handle === 'e' || handle === 'ne' || handle === 'se'
  const north = handle === 'n' || handle === 'nw' || handle === 'ne'
  const south = handle === 's' || handle === 'se' || handle === 'sw'
  let width: number
  if ((east || west) && (north || south)) {
    const fromX = origin.width + (west ? -dx : dx)
    const fromY = (origin.height + (north ? -dy : dy)) * aspect
    width = Math.abs(fromX - origin.width) >= Math.abs(fromY - origin.width) ? fromX : fromY
  }
  else if (east || west) width = origin.width + (west ? -dx : dx)
  else width = (origin.height + (north ? -dy : dy)) * aspect
  width = clamp(width, limits.minWidth, limits.maxWidth)
  const height = width / aspect
  return placeAspect(origin, handle, width, height, bounds)
}

function resizeFree(origin: CropRect, handle: CropHandle, dx: number, dy: number, bounds: CropBounds): CropRect {
  const min = minimumCropEdge(bounds)
  const west = handle === 'w' || handle === 'nw' || handle === 'sw'
  const east = handle === 'e' || handle === 'ne' || handle === 'se'
  const north = handle === 'n' || handle === 'nw' || handle === 'ne'
  const south = handle === 's' || handle === 'se' || handle === 'sw'
  let x1 = origin.x
  let y1 = origin.y
  let x2 = origin.x + origin.width
  let y2 = origin.y + origin.height
  if (west) x1 += dx
  if (east) x2 += dx
  if (north) y1 += dy
  if (south) y2 += dy
  if (x2 - x1 < min) {
    if (west && !east) x1 = x2 - min
    else x2 = x1 + min
  }
  if (y2 - y1 < min) {
    if (north && !south) y1 = y2 - min
    else y2 = y1 + min
  }
  x1 = clamp(x1, 0, bounds.width - min)
  x2 = clamp(x2, min, bounds.width)
  if (x2 - x1 < min) {
    if (west && !east) x1 = x2 - min
    else x2 = x1 + min
  }
  y1 = clamp(y1, 0, bounds.height - min)
  y2 = clamp(y2, min, bounds.height)
  if (y2 - y1 < min) {
    if (north && !south) y1 = y2 - min
    else y2 = y1 + min
  }
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 }
}

export function resizeCrop(origin: CropRect, handle: CropHandle, dx: number, dy: number, bounds: CropBounds, aspect: number | null): CropRect {
  if (handle === 'move') {
    return {
      x: clamp(origin.x + dx, 0, bounds.width - origin.width),
      y: clamp(origin.y + dy, 0, bounds.height - origin.height),
      width: origin.width,
      height: origin.height,
    }
  }
  return aspect ? resizeAspect(origin, handle, dx, dy, bounds, aspect) : resizeFree(origin, handle, dx, dy, bounds)
}

/** Integer source pixels used for the readout and the exported canvas. */
export function outputCrop(rect: CropRect, bounds: CropBounds): CropRect {
  let width = Math.max(1, Math.round(rect.width))
  let height = Math.max(1, Math.round(rect.height))
  let x = Math.round(rect.x)
  let y = Math.round(rect.y)
  if (x < 0) x = 0
  if (y < 0) y = 0
  if (x > bounds.width - 1) x = bounds.width - 1
  if (y > bounds.height - 1) y = bounds.height - 1
  if (x + width > bounds.width) width = bounds.width - x
  if (y + height > bounds.height) height = bounds.height - y
  width = Math.max(1, width)
  height = Math.max(1, height)
  return { x, y, width, height }
}

// Explicit coordinates must survive the editor's export projection unchanged.
// Unlike interactive drags, a precise request never authorizes a snap or clamp.
export function isExactCrop(rect: CropRect, bounds: CropBounds, aspect: number | null) {
  if (![rect.x, rect.y, rect.width, rect.height].every(Number.isSafeInteger)) return false
  if (Math.min(rect.width, rect.height) < minimumCropEdge(bounds)) return false
  if (aspect !== null && rect.width / rect.height !== aspect) return false
  const output = outputCrop(rect, bounds)
  return output.x === rect.x && output.y === rect.y && output.width === rect.width && output.height === rect.height
}

export function cropFilename(name: string, mimeType: 'image/jpeg' | 'image/png' | 'image/webp') {
  const safeName = [...name].map(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? '_' : character).join('')
  const base = safeName.replace(/\.[^.]*$/, '').replace(/[<>:"/\\|?*]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '') || 'image'
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mimeType]
  return `${base}-cropped.${extension}`
}
