/**
 * Preview-only geometry for the Video Contact Sheet page. The real grid maths
 * lives in `processing/video-contact-sheet/layout`; this module only sizes the
 * placeholder that is shown before a sheet exists.
 */
export {
  CONTACT_SHEET_COLUMN_COUNTS,
  CONTACT_SHEET_FRAME_COUNTS,
  CONTACT_SHEET_MAX_SPACING,
  contactSheetRows,
} from '../processing/video-contact-sheet/layout'

export interface ContactSheetLayout {
  frames: number
  columns: number
  /** Frame width ÷ height, read from the real video metadata. */
  aspectRatio: number
  /** Gap between frames, which is also the outer margin, in px. */
  spacing: number
  /** Height of the timestamp strip under each frame, in px. */
  captionHeight: number
}

/**
 * Width that keeps the whole canvas inside the available height.
 *
 * The result is a linear function of that height (`width = coefficient × height
 * + offset`) so the page can express it as a CSS `calc()` and stay responsive
 * to viewport changes without measuring the DOM. The offset carries the gap and
 * caption chrome, which do not scale with the frames.
 */
export function contactSheetFitScale(layout: ContactSheetLayout): { coefficient: number, offset: number } {
  const rows = Math.ceil(layout.frames / layout.columns)
  const { columns, spacing, captionHeight, aspectRatio } = layout
  if (!Number.isFinite(rows) || rows < 1 || !Number.isFinite(aspectRatio) || aspectRatio <= 0) return { coefficient: 0, offset: 0 }
  const coefficient = columns * aspectRatio / rows
  const chrome = 2 * spacing + rows * captionHeight + (rows - 1) * spacing
  const offset = (columns - 1) * spacing + 2 * spacing - coefficient * chrome
  return { coefficient, offset }
}
