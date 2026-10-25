import { ContactSheetError } from './errors'
import type { ContactSheetFormat, ContactSheetSettings } from './types'

export const CONTACT_SHEET_FRAME_COUNTS = [4, 9, 16, 25] as const
export const CONTACT_SHEET_COLUMN_COUNTS = [2, 3, 4, 5] as const
export const CONTACT_SHEET_MIN_SPACING = 0
export const CONTACT_SHEET_MAX_SPACING = 24
export const CONTACT_SHEET_DEFAULT_SPACING = 8
/** Longest edge of a single frame before the canvas limits apply. */
export const CONTACT_SHEET_MAX_FRAME_EDGE = 480
/** Hard canvas limits shared by every output format. */
export const CONTACT_SHEET_MAX_CANVAS_EDGE = 4096
export const CONTACT_SHEET_MAX_CANVAS_PIXELS = 16_000_000
export const CONTACT_SHEET_MIN_FONT_SIZE = 11
/** Caption height as a multiple of the caption font size. */
const CAPTION_LINE = 1.7
/** Caption font size as a fraction of the frame height. */
const CAPTION_SCALE = 0.13
const MAX_FIT_ATTEMPTS = 12

export interface ContactSheetCell {
  index: number
  x: number
  y: number
  width: number
  height: number
}

export interface ContactSheetLayout {
  frames: number
  columns: number
  rows: number
  spacing: number
  frameWidth: number
  frameHeight: number
  /** Height reserved under each frame; 0 when timestamps are off. */
  captionHeight: number
  /** Timestamp font size in output pixels; 0 when timestamps are off. */
  fontSize: number
  width: number
  height: number
  cells: ContactSheetCell[]
}

export interface ContactSheetLayoutInput {
  frames: number
  columns: number
  /** Frame width ÷ height, from the real video metadata. */
  aspectRatio: number
  spacing: number
  showTimestamps: boolean
  /** Source pixels, so a small video is never upscaled past its own size. */
  sourceWidth?: number
  sourceHeight?: number
  maxFrameEdge?: number
}

/** Rows needed for a frame count; the last row may be partially filled. */
export function contactSheetRows(frames: number, columns: number): number {
  if (!Number.isFinite(frames) || frames < 1 || !Number.isFinite(columns) || columns < 1) return 0
  return Math.ceil(frames / columns)
}

/** Stable identity of the visual settings, used to detect an outdated sheet. */
export function contactSheetLayoutKey(settings: ContactSheetSettings): string {
  return [
    settings.frames,
    settings.columns,
    settings.spacing,
    settings.background,
    settings.showTimestamps ? 'ts' : 'no-ts',
    settings.showNumbers ? 'num' : 'no-num',
  ].join('|')
}

function captionMetrics(frameHeight: number, showTimestamps: boolean) {
  if (!showTimestamps) return { fontSize: 0, captionHeight: 0 }
  const fontSize = Math.max(CONTACT_SHEET_MIN_FONT_SIZE, Math.round(frameHeight * CAPTION_SCALE))
  return { fontSize, captionHeight: Math.round(fontSize * CAPTION_LINE) }
}

function buildLayout(
  frames: number,
  columns: number,
  spacing: number,
  showTimestamps: boolean,
  frameWidth: number,
  frameHeight: number,
): ContactSheetLayout {
  const rows = contactSheetRows(frames, columns)
  const { fontSize, captionHeight } = captionMetrics(frameHeight, showTimestamps)
  const width = 2 * spacing + columns * frameWidth + (columns - 1) * spacing
  const height = 2 * spacing + rows * (frameHeight + captionHeight) + (rows - 1) * spacing
  const cells: ContactSheetCell[] = Array.from({ length: frames }, (_, index) => ({
    index,
    x: spacing + (index % columns) * (frameWidth + spacing),
    y: spacing + Math.floor(index / columns) * (frameHeight + captionHeight + spacing),
    width: frameWidth,
    height: frameHeight,
  }))
  return { frames, columns, rows, spacing, frameWidth, frameHeight, captionHeight, fontSize, width, height, cells }
}

function withinCanvasLimits(layout: ContactSheetLayout) {
  return layout.width <= CONTACT_SHEET_MAX_CANVAS_EDGE
    && layout.height <= CONTACT_SHEET_MAX_CANVAS_EDGE
    && layout.width * layout.height <= CONTACT_SHEET_MAX_CANVAS_PIXELS
}

/**
 * Grid geometry for one contact sheet.
 *
 * Frames keep the video aspect ratio, are never upscaled past the source, and
 * are capped at `maxFrameEdge` on their longest side. When the whole sheet would
 * break a canvas limit, every frame shrinks proportionally — content is never
 * cropped. A partial last row simply leaves background-coloured space.
 */
export function contactSheetLayout(input: ContactSheetLayoutInput): ContactSheetLayout {
  const { frames, columns, aspectRatio, showTimestamps } = input
  const spacing = input.spacing
  if (!Number.isInteger(frames) || frames < 1 || frames > 100) {
    throw new ContactSheetError('invalid-settings', 'Choose a whole number of frames from 1 to 100.')
  }
  if (!Number.isInteger(columns) || columns < 1 || columns > 10) {
    throw new ContactSheetError('invalid-settings', 'Choose between 1 and 10 columns.')
  }
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) {
    throw new ContactSheetError('invalid-settings', 'Unable to read the video resolution. Try another video.')
  }
  if (!Number.isFinite(spacing) || spacing < CONTACT_SHEET_MIN_SPACING || spacing > CONTACT_SHEET_MAX_SPACING) {
    throw new ContactSheetError('invalid-settings', `Choose a spacing from ${CONTACT_SHEET_MIN_SPACING} to ${CONTACT_SHEET_MAX_SPACING} pixels.`)
  }
  const maxEdge = input.maxFrameEdge ?? CONTACT_SHEET_MAX_FRAME_EDGE
  const sourceWidth = input.sourceWidth && input.sourceWidth > 0 ? input.sourceWidth : Number.POSITIVE_INFINITY
  const sourceHeight = input.sourceHeight && input.sourceHeight > 0 ? input.sourceHeight : Number.POSITIVE_INFINITY

  // Landscape/square frames are limited by width, portrait frames by height.
  let frameWidth: number
  let frameHeight: number
  if (aspectRatio >= 1) {
    frameWidth = Math.min(maxEdge, sourceWidth)
    frameHeight = frameWidth / aspectRatio
  }
  else {
    frameHeight = Math.min(maxEdge, sourceHeight)
    frameWidth = frameHeight * aspectRatio
  }
  frameWidth = Math.max(1, Math.round(frameWidth))
  frameHeight = Math.max(1, Math.round(frameHeight))

  for (let attempt = 0; attempt < MAX_FIT_ATTEMPTS; attempt += 1) {
    const layout = buildLayout(frames, columns, spacing, showTimestamps, frameWidth, frameHeight)
    if (withinCanvasLimits(layout)) return layout
    const scale = Math.min(
      CONTACT_SHEET_MAX_CANVAS_EDGE / layout.width,
      CONTACT_SHEET_MAX_CANVAS_EDGE / layout.height,
      Math.sqrt(CONTACT_SHEET_MAX_CANVAS_PIXELS / (layout.width * layout.height)),
    )
    // Rounding can leave the sheet a pixel over, so shrink by at least one.
    frameWidth = Math.max(1, Math.min(frameWidth - 1, Math.floor(frameWidth * scale)))
    frameHeight = Math.max(1, Math.min(frameHeight - 1, Math.floor(frameHeight * scale)))
    if (frameWidth === 1 && frameHeight === 1) break
  }
  throw new ContactSheetError('too-large', 'This contact sheet would be too large to render. Choose fewer frames or columns.')
}

/** Reject settings that the UI never offers, before any video work starts. */
export function assertContactSheetSettings(settings: ContactSheetSettings, format: ContactSheetFormat, quality: number): void {
  if (!CONTACT_SHEET_FRAME_COUNTS.includes(settings.frames as typeof CONTACT_SHEET_FRAME_COUNTS[number])) {
    throw new ContactSheetError('invalid-settings', 'Choose 4, 9, 16, or 25 frames.')
  }
  if (!CONTACT_SHEET_COLUMN_COUNTS.includes(settings.columns as typeof CONTACT_SHEET_COLUMN_COUNTS[number])) {
    throw new ContactSheetError('invalid-settings', 'Choose 2, 3, 4, or 5 columns.')
  }
  if (!Number.isInteger(settings.spacing) || settings.spacing < CONTACT_SHEET_MIN_SPACING || settings.spacing > CONTACT_SHEET_MAX_SPACING) {
    throw new ContactSheetError('invalid-settings', `Choose a spacing from ${CONTACT_SHEET_MIN_SPACING} to ${CONTACT_SHEET_MAX_SPACING} pixels.`)
  }
  if (settings.background !== 'black' && settings.background !== 'white') {
    throw new ContactSheetError('invalid-settings', 'Choose a black or white background.')
  }
  if (format !== 'png' && format !== 'jpg') {
    throw new ContactSheetError('invalid-settings', 'Choose PNG or JPG.')
  }
  if (format === 'jpg' && (!Number.isFinite(quality) || quality < 1 || quality > 100)) {
    throw new ContactSheetError('invalid-settings', 'Choose a JPG quality from 1% to 100%.')
  }
}
