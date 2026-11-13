export type PrintLayoutRotation = 0 | 90 | 180 | 270

/** Source dimensions are measured after decoding and EXIF orientation normalization. */
export interface PrintLayoutImage {
  /** Non-blank and unique within the input image array. */
  id: string
  /** Positive integer source width in pixels. */
  widthPx: number
  /** Positive integer source height in pixels. */
  heightPx: number
  /** Clockwise user rotation only; EXIF orientation must not be applied again. */
  rotation: PrintLayoutRotation
}

interface PrintLayoutBaseOptions {
  /** Array order is the user's current order; an empty array is valid. */
  images: readonly PrintLayoutImage[]
  paper: 'A4'
  orientation: 'portrait' | 'landscape'
  /** Finite, non-negative margin on every edge; must leave positive content dimensions. */
  marginMm: number
  /** Finite, non-negative spacing between images, in millimeters. */
  gapMm: number
}

/** Numeric and image identity constraints are validated by calculatePrintLayout at runtime. */
export type PrintLayoutOptions = PrintLayoutBaseOptions & (
  | {
    mode: 'grid'
    /** Images per page, not the number of columns. */
    grid: 1 | 2 | 4 | 6
  }
  | {
    mode: 'auto'
    grid?: never
  }
)

/** All positions use a paper-top-left origin, with X rightwards and Y downwards. */
export interface PrintLayoutItem {
  imageId: string
  /** Left edge of the final, rotated bounding box, in millimeters. */
  xMm: number
  /** Top edge of the final, rotated bounding box, in millimeters. */
  yMm: number
  /** Final bounding-box width after rotation and scaling, in millimeters. */
  widthMm: number
  /** Final bounding-box height after rotation and scaling, in millimeters. */
  heightMm: number
  /** Preserved clockwise user rotation for preview and PDF renderers. */
  rotation: PrintLayoutRotation
}

/** One physical sheet and one PDF page; contains only serializable layout data. */
export interface PrintLayoutPage {
  widthMm: number
  heightMm: number
  /** Layout order within this page. */
  items: PrintLayoutItem[]
}

export interface PrintLayoutResult {
  /** Empty when the input image array is empty. */
  pages: PrintLayoutPage[]
}
