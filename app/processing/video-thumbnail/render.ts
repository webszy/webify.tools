import type { CropRect } from '../image-crop/geometry'
import { ThumbnailError } from './errors'
import { layoutThumbnailText, type TextMeasurer, type ThumbnailTextLayout } from './text'
import type { ThumbnailTitle } from './types'

export interface ThumbnailRenderInput {
  source: CanvasImageSource
  /** Integer source-pixel rectangle, shared with the preview. */
  crop: CropRect
  /** Output size in pixels. */
  width: number
  height: number
  title: ThumbnailTitle
}

/** Size and reset the target canvas; a clamped canvas is a failure, not a crop. */
export function prepareCanvas(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw new ThumbnailError('canvas', 'The thumbnail size is invalid.')
  }
  try {
    canvas.width = width
    canvas.height = height
  }
  catch (cause) {
    throw new ThumbnailError('canvas', 'This browser could not create the thumbnail canvas.', { cause })
  }
  // Some browsers silently clamp an oversized canvas; the image would be cropped.
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = 0
    canvas.height = 0
    throw new ThumbnailError('too-large', 'This thumbnail is too large for your browser to render.')
  }
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) {
    canvas.width = 0
    canvas.height = 0
    throw new ThumbnailError('canvas', 'This browser could not draw the thumbnail.')
  }
  return context
}

function drawTitle(
  context: CanvasRenderingContext2D,
  layout: ThumbnailTextLayout,
  color: ThumbnailTitle['color'],
  width: number,
): void {
  context.save()
  context.font = layout.font
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = color === 'black' ? '#000000' : '#ffffff'
  // One soft shadow keeps the text readable on busy frames without new settings.
  context.shadowColor = color === 'black' ? 'rgba(255, 255, 255, 0.65)' : 'rgba(0, 0, 0, 0.55)'
  context.shadowBlur = Math.max(2, layout.fontSize * 0.12)
  context.shadowOffsetY = Math.max(1, layout.fontSize * 0.03)
  for (const [index, line] of layout.lines.entries()) {
    context.fillText(line, width / 2, layout.top + index * layout.lineHeight + layout.lineHeight / 2)
  }
  context.restore()
}

/**
 * Draw the cover into `canvas`: opaque background, the cropped frame, then the
 * title. The preview and the export call this same function, so a layout that
 * looks right while editing is the layout that gets encoded.
 *
 * Returns the text layout that was drawn, or `null` when no title was painted.
 */
export function renderThumbnail(canvas: HTMLCanvasElement, input: ThumbnailRenderInput): ThumbnailTextLayout | null {
  const { crop, width, height, title } = input
  const context = prepareCanvas(canvas, width, height)
  // Opaque base: JPEG has no alpha channel and a cleared canvas would turn black.
  context.fillStyle = '#000000'
  context.fillRect(0, 0, width, height)
  try {
    context.drawImage(input.source, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height)
  }
  catch (cause) {
    throw new ThumbnailError('frame', 'Unable to draw the selected video frame.', { cause })
  }
  if (!title.enabled) return null
  const text = title.text.trim()
  if (!text) return null
  const measure: TextMeasurer = (value, font) => {
    context.font = font
    return context.measureText(value).width
  }
  const layout = layoutThumbnailText({
    text,
    size: title.size,
    position: title.position,
    width,
    height,
    measure,
  })
  drawTitle(context, layout, title.color, width)
  return layout
}

/** Release the pixels a large canvas keeps alive. */
export function releaseCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return
  canvas.width = 0
  canvas.height = 0
}
