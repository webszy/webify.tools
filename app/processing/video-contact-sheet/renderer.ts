import { ContactSheetError } from './errors'
import type { ContactSheetCell, ContactSheetLayout } from './layout'
import type { ContactSheetBackground } from './types'

export const CONTACT_SHEET_FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'

export interface ContactSheetColors {
  /** Canvas background, also the colour of the gaps and the last-row slack. */
  fill: string
  text: string
  badge: string
  badgeText: string
}

/** Text follows the background so labels stay readable either way. */
export function contactSheetColors(background: ContactSheetBackground): ContactSheetColors {
  return background === 'white'
    ? { fill: '#ffffff', text: '#111827', badge: 'rgba(15, 23, 42, 0.72)', badgeText: '#ffffff' }
    : { fill: '#000000', text: '#ffffff', badge: 'rgba(0, 0, 0, 0.62)', badgeText: '#ffffff' }
}

/** Fill the whole sheet before anything is drawn, so no pixel stays unset. */
export function paintBackground(
  context: CanvasRenderingContext2D,
  layout: ContactSheetLayout,
  background: ContactSheetBackground,
): void {
  const { fill } = contactSheetColors(background)
  context.save()
  context.fillStyle = fill
  context.fillRect(0, 0, layout.width, layout.height)
  context.restore()
}

export interface PaintFrameOptions {
  /** 1-based frame number, drawn when numbers are enabled. */
  number: number
  /** `HH:MM:SS` sample time, drawn when timestamps are enabled. */
  label: string
  background: ContactSheetBackground
  showNumbers: boolean
  showTimestamps: boolean
}

/**
 * Draw one already-decoded video frame plus its optional labels.
 *
 * The frame keeps the video aspect ratio because the cell was sized from it, so
 * nothing is stretched or cropped.
 */
export function paintFrame(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  cell: ContactSheetCell,
  layout: ContactSheetLayout,
  options: PaintFrameOptions,
): void {
  try {
    context.drawImage(source, cell.x, cell.y, cell.width, cell.height)
  }
  catch (cause) {
    throw new ContactSheetError('draw', 'Unable to draw a video frame onto the contact sheet.', { cause })
  }
  if (options.showNumbers) paintNumber(context, cell, layout, options)
  if (options.showTimestamps && layout.captionHeight > 0) paintTimestamp(context, cell, layout, options)
}

function paintNumber(
  context: CanvasRenderingContext2D,
  cell: ContactSheetCell,
  layout: ContactSheetLayout,
  options: PaintFrameOptions,
): void {
  const colors = contactSheetColors(options.background)
  const fontSize = Math.max(10, Math.round((layout.fontSize || 16) * 0.9))
  const paddingX = Math.max(4, Math.round(fontSize * 0.45))
  const paddingY = Math.max(2, Math.round(fontSize * 0.25))
  const text = String(options.number).padStart(2, '0')
  const boxWidth = Math.min(cell.width, Math.round(fontSize * 1.6 + paddingX * 2))
  const boxHeight = Math.min(cell.height, fontSize + paddingY * 2)
  const offset = Math.max(4, Math.round(cell.width * 0.02))
  context.save()
  context.fillStyle = colors.badge
  context.fillRect(cell.x + offset, cell.y + offset, boxWidth, boxHeight)
  context.fillStyle = colors.badgeText
  context.font = `600 ${fontSize}px ${CONTACT_SHEET_FONT_STACK}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillText(text, cell.x + offset + boxWidth / 2, cell.y + offset + boxHeight / 2)
  context.restore()
}

function paintTimestamp(
  context: CanvasRenderingContext2D,
  cell: ContactSheetCell,
  layout: ContactSheetLayout,
  options: PaintFrameOptions,
): void {
  const colors = contactSheetColors(options.background)
  context.save()
  context.fillStyle = colors.text
  context.font = `500 ${layout.fontSize}px ${CONTACT_SHEET_FONT_STACK}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  // Centred in the reserved strip below the frame, never over the picture.
  context.fillText(options.label, cell.x + cell.width / 2, cell.y + cell.height + layout.captionHeight / 2)
  context.restore()
}
