import type { ImageCompressionMimeType } from '../image-compression/types'
import type { RedactionRegion } from './types'
import { MIN_DRAG_CSS_PX } from './types'

export interface ContentBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface NormalizedRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PixelRect {
  x: number
  y: number
  width: number
  height: number
}

export interface RegionHistory {
  past: RedactionRegion[][]
  present: RedactionRegion[]
  future: RedactionRegion[][]
}

const HISTORY_LIMIT = 100

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** Division and multiplication can leave an exact pixel edge just above an integer. */
function snapPixelEdge(value: number): number {
  const integer = Math.round(value)
  return Math.abs(value - integer) <= Number.EPSILON * Math.max(1, Math.abs(value)) * 8 ? integer : value
}

function copyRegions(regions: readonly RedactionRegion[]): RedactionRegion[] {
  return regions.map(region => ({
    id: region.id,
    type: region.type,
    x: region.x,
    y: region.y,
    width: region.width,
    height: region.height,
  }))
}

/** object-fit: contain. The returned rectangle is the image; the remainder is letterbox. */
export function containBounds(stageWidth: number, stageHeight: number, sourceWidth: number, sourceHeight: number): ContentBounds {
  if (!(stageWidth > 0) || !(stageHeight > 0) || !(sourceWidth > 0) || !(sourceHeight > 0)) {
    return { x: 0, y: 0, width: 0, height: 0 }
  }
  const scale = Math.min(stageWidth / sourceWidth, stageHeight / sourceHeight)
  const width = sourceWidth * scale
  const height = sourceHeight * scale
  return { x: (stageWidth - width) / 2, y: (stageHeight - height) / 2, width, height }
}

/** Very long images start at actual size so their short edge remains editable. */
export function initialEditorZoom(stageWidth: number, stageHeight: number, sourceWidth: number, sourceHeight: number): number | null {
  const fitted = containBounds(stageWidth, stageHeight, sourceWidth, sourceHeight)
  return Math.min(fitted.width, fitted.height) < MIN_DRAG_CSS_PX * 4 ? 1 : null
}

/** Scroll-content coordinates; small images keep their centered letterbox. */
export function editorBounds(stageWidth: number, stageHeight: number, sourceWidth: number, sourceHeight: number, zoom: number | null): ContentBounds {
  if (zoom === null) return containBounds(stageWidth, stageHeight, sourceWidth, sourceHeight)
  const width = sourceWidth * zoom
  const height = sourceHeight * zoom
  return { x: Math.max(0, (stageWidth - width) / 2), y: Math.max(0, (stageHeight - height) / 2), width, height }
}

/** Validate coordinate-form input rather than silently clamping a user's box. */
export function sourcePixelsToNormalized(rect: PixelRect, sourceWidth: number, sourceHeight: number): NormalizedRect | null {
  if (![rect.x, rect.y, rect.width, rect.height, sourceWidth, sourceHeight].every(Number.isInteger)) return null
  if (!(sourceWidth > 0) || !(sourceHeight > 0) || rect.x < 0 || rect.y < 0 || rect.width < 1 || rect.height < 1) return null
  if (rect.x + rect.width > sourceWidth || rect.y + rect.height > sourceHeight) return null
  return { x: rect.x / sourceWidth, y: rect.y / sourceHeight, width: rect.width / sourceWidth, height: rect.height / sourceHeight }
}

/** Stage CSS pixels → normalized image coordinates. Letterbox points return null. */
export function pointerToNormalized(pointerX: number, pointerY: number, bounds: ContentBounds): { x: number, y: number } | null {
  if (!(bounds.width > 0) || !(bounds.height > 0)) return null
  const x = (pointerX - bounds.x) / bounds.width
  const y = (pointerY - bounds.y) / bounds.height
  if (x < 0 || y < 0 || x > 1 || y > 1) return null
  return { x, y }
}

/**
 * Drag rectangle in stage CSS pixels. Endpoints outside the image clamp to the
 * content edge. Set minCss to 0 to preview a drag that is not yet committable.
 */
export function dragToNormalized(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  bounds: ContentBounds,
  minCss = MIN_DRAG_CSS_PX,
): NormalizedRect | null {
  const start = pointerToNormalized(startX, startY, bounds)
  if (!start) return null
  const clampedX = Math.min(bounds.x + bounds.width, Math.max(bounds.x, currentX))
  const clampedY = Math.min(bounds.y + bounds.height, Math.max(bounds.y, currentY))
  const end = pointerToNormalized(clampedX, clampedY, bounds)
  if (!end) return null
  const x = Math.min(start.x, end.x)
  const y = Math.min(start.y, end.y)
  const width = Math.abs(end.x - start.x)
  const height = Math.abs(end.y - start.y)
  if (width <= 0 || height <= 0) return null
  if (minCss > 0 && (width * bounds.width < minCss || height * bounds.height < minCss)) return null
  return { x, y, width, height }
}

/** Normalized image coordinates → integer source pixels, clamped inside the bitmap. */
export function normalizedToSourcePixels(region: NormalizedRect, sourceWidth: number, sourceHeight: number): PixelRect | null {
  if (!(sourceWidth > 0) || !(sourceHeight > 0)) return null
  if (![region.x, region.y, region.width, region.height].every(Number.isFinite)) return null
  const left = snapPixelEdge(clamp01(region.x) * sourceWidth)
  const top = snapPixelEdge(clamp01(region.y) * sourceHeight)
  const right = snapPixelEdge(clamp01(region.x + region.width) * sourceWidth)
  const bottom = snapPixelEdge(clamp01(region.y + region.height) * sourceHeight)
  const x = Math.max(0, Math.floor(Math.min(left, right)))
  const y = Math.max(0, Math.floor(Math.min(top, bottom)))
  const rightPx = Math.min(sourceWidth, Math.ceil(Math.max(left, right)))
  const bottomPx = Math.min(sourceHeight, Math.ceil(Math.max(top, bottom)))
  const width = rightPx - x
  const height = bottomPx - y
  if (width < 1 || height < 1) return null
  return { x, y, width, height }
}

/** Map a source-pixel rectangle into a destination bitmap, then clamp. */
export function regionPixelRect(
  region: NormalizedRect,
  destinationWidth: number,
  destinationHeight: number,
  sourceWidth: number,
  sourceHeight: number,
): PixelRect | null {
  const source = normalizedToSourcePixels(region, sourceWidth, sourceHeight)
  if (!source || !(destinationWidth > 0) || !(destinationHeight > 0)) return null
  if (destinationWidth === sourceWidth && destinationHeight === sourceHeight) return source
  const x = snapPixelEdge(source.x * destinationWidth / sourceWidth)
  const y = snapPixelEdge(source.y * destinationHeight / sourceHeight)
  const right = Math.min(destinationWidth, snapPixelEdge((source.x + source.width) * destinationWidth / sourceWidth))
  const bottom = Math.min(destinationHeight, snapPixelEdge((source.y + source.height) * destinationHeight / sourceHeight))
  const left = Math.max(0, Math.floor(x))
  const top = Math.max(0, Math.floor(y))
  const width = Math.min(destinationWidth, Math.ceil(right)) - left
  const height = Math.min(destinationHeight, Math.ceil(bottom)) - top
  if (width < 1 || height < 1) return null
  return { x: left, y: top, width, height }
}

/** Later regions win. The point is normalized to the image, not the stage. */
export function hitTestRegion(regions: readonly RedactionRegion[], x: number, y: number): string | null {
  for (let index = regions.length - 1; index >= 0; index -= 1) {
    const region = regions[index]!
    if (x >= region.x && y >= region.y && x <= region.x + region.width && y <= region.y + region.height) return region.id
  }
  return null
}

/** Source-pixel block size. Scales with the image so a retina screenshot still reads as blocks. */
export function pixelBlockSize(sourceWidth: number, sourceHeight: number): number {
  const shorter = Math.min(sourceWidth, sourceHeight)
  if (!(shorter > 0)) return 1
  return Math.min(72, Math.max(8, Math.round(shorter / 48)))
}

export function blurRadius(sourceWidth: number, sourceHeight: number): number {
  const shorter = Math.min(sourceWidth, sourceHeight)
  if (!(shorter > 0)) return 1
  return Math.min(56, Math.max(8, Math.round(shorter / 36)))
}

/** Map a source-pixel effect size onto the destination bitmap. */
export function effectPixels(sourceSize: number, destinationSize: number, sourceEffect: number): number {
  if (!(sourceSize > 0) || !(destinationSize > 0)) return Math.max(1, Math.round(sourceEffect))
  return Math.max(1, Math.round(sourceEffect * destinationSize / sourceSize))
}

export function emptyHistory(): RegionHistory {
  return { past: [], present: [], future: [] }
}

export function canUndo(history: RegionHistory): boolean {
  return history.past.length > 0
}

export function canRedo(history: RegionHistory): boolean {
  return history.future.length > 0
}

export function commitRegions(history: RegionHistory, next: readonly RedactionRegion[]): RegionHistory {
  return {
    past: [...history.past, copyRegions(history.present)].slice(-HISTORY_LIMIT),
    present: copyRegions(next),
    future: [],
  }
}

export function undoRegions(history: RegionHistory): RegionHistory {
  if (!history.past.length) return history
  const previous = history.past[history.past.length - 1]!
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  }
}

export function redoRegions(history: RegionHistory): RegionHistory {
  if (!history.future.length) return history
  const [next, ...rest] = history.future
  return {
    past: [...history.past, history.present],
    present: next!,
    future: rest,
  }
}

export function redactedFilename(name: string, mimeType: ImageCompressionMimeType): string {
  const safeName = [...name].map(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? '_' : character).join('')
  const base = safeName.replace(/\.[^.]*$/, '').replace(/[<>:"/\\|?*]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '') || 'image'
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mimeType]
  return `${base}-redacted.${extension}`
}
