import { ProcessingError, throwIfProcessingAborted } from '../errors'
import { blurRadius, effectPixels, pixelBlockSize, regionPixelRect } from './geometry'
import type { PixelRect } from './geometry'
import { redactPatch } from './pixels'
import type { RedactionRegion } from './types'
import { MAX_CANVAS_DIMENSION, MAX_CANVAS_PIXELS } from './types'

type DrawableContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Include the pixels each overlapping effect needs, working backwards from the visible area. */
export function redactionPreviewTile(
  sourceWidth: number,
  sourceHeight: number,
  regions: readonly RedactionRegion[],
  destinationWidth: number,
  destinationHeight: number,
  viewport: PixelRect,
): PixelRect {
  let left = Math.max(0, viewport.x)
  let top = Math.max(0, viewport.y)
  let right = Math.min(destinationWidth, viewport.x + viewport.width)
  let bottom = Math.min(destinationHeight, viewport.y + viewport.height)
  if (right <= left || bottom <= top) return { x: left, y: top, width: 0, height: 0 }
  const block = effectPixels(sourceWidth, destinationWidth, pixelBlockSize(sourceWidth, sourceHeight))
  const halo = 2 * effectPixels(sourceWidth, destinationWidth, blurRadius(sourceWidth, sourceHeight))
  for (let index = regions.length - 1; index >= 0; index -= 1) {
    const region = regions[index]!
    if (region.type === 'solid') continue
    const rect = regionPixelRect(region, destinationWidth, destinationHeight, sourceWidth, sourceHeight)
    if (!rect) continue
    const x = Math.max(left, rect.x)
    const y = Math.max(top, rect.y)
    const farX = Math.min(right, rect.x + rect.width)
    const farY = Math.min(bottom, rect.y + rect.height)
    if (farX <= x || farY <= y) continue
    if (region.type === 'blur') {
      left = Math.min(left, Math.max(rect.x, x - halo))
      top = Math.min(top, Math.max(rect.y, y - halo))
      right = Math.max(right, Math.min(rect.x + rect.width, farX + halo))
      bottom = Math.max(bottom, Math.min(rect.y + rect.height, farY + halo))
    }
    else {
      left = Math.min(left, rect.x + Math.floor((x - rect.x) / block) * block)
      top = Math.min(top, rect.y + Math.floor((y - rect.y) / block) * block)
      right = Math.max(right, Math.min(rect.x + rect.width, rect.x + Math.ceil((farX - rect.x) / block) * block))
      bottom = Math.max(bottom, Math.min(rect.y + rect.height, rect.y + Math.ceil((farY - rect.y) / block) * block))
    }
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}

export function assertExportDimensions(width: number, height: number): void {
  if (!width || !height || width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION || width * height > MAX_CANVAS_PIXELS) {
    throw new ProcessingError('processing-failed', 'This image is too large for your browser to process.')
  }
}

/**
 * Draw the oriented source, then replace each region in order.
 * Selection chrome is not part of this paint.
 */
export function paintRedactedImage(
  context: DrawableContext,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  regions: readonly RedactionRegion[],
  destinationWidth: number,
  destinationHeight: number,
  signal?: AbortSignal,
  viewport?: PixelRect,
): void {
  throwIfProcessingAborted(signal)
  const offsetX = viewport?.x ?? 0
  const offsetY = viewport?.y ?? 0
  const width = viewport?.width ?? destinationWidth
  const height = viewport?.height ?? destinationHeight
  context.clearRect(0, 0, width, height)
  context.imageSmoothingEnabled = true
  if ('imageSmoothingQuality' in context) context.imageSmoothingQuality = 'high'
  context.drawImage(source, -offsetX, -offsetY, destinationWidth, destinationHeight)
  const block = effectPixels(sourceWidth, destinationWidth, pixelBlockSize(sourceWidth, sourceHeight))
  const radius = effectPixels(sourceWidth, destinationWidth, blurRadius(sourceWidth, sourceHeight))
  for (const region of regions) {
    throwIfProcessingAborted(signal)
    const rect = regionPixelRect(region, destinationWidth, destinationHeight, sourceWidth, sourceHeight)
    if (!rect) continue
    // Preview zoom must not allocate a patch as large as the entire long image.
    let x = Math.max(0, rect.x - offsetX)
    let y = Math.max(0, rect.y - offsetY)
    const right = Math.min(width, rect.x + rect.width - offsetX)
    const bottom = Math.min(height, rect.y + rect.height - offsetY)
    if (right <= x || bottom <= y) continue
    if (viewport && region.type === 'pixelate') {
      // Keep blocks anchored to the region while scrolling, including the halo.
      if (rect.x < offsetX) x = -((offsetX - rect.x) % block)
      if (rect.y < offsetY) y = -((offsetY - rect.y) % block)
    }
    const patchWidth = right - x
    const patchHeight = bottom - y
    const image = context.getImageData(x, y, patchWidth, patchHeight)
    const next = redactPatch(image.data, patchWidth, patchHeight, region.type, block, radius)
    const data = new Uint8ClampedArray(patchWidth * patchHeight * 4)
    data.set(next)
    context.putImageData(new ImageData(data, patchWidth, patchHeight), x, y)
  }
}
