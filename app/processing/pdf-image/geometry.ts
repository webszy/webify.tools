import { MAX_RASTER_PIXELS, MAX_RASTER_SIDE, PDF_DPI } from './limits'
import { PdfImageError } from './shared'

export { PDF_DPI }
export type PdfResolution = keyof typeof PDF_DPI
export type PaperSize = 'a4' | 'letter' | 'fit'
export type PageMargin = 0 | 10

export function rasterScale(width: number, height: number, dpi: number) {
  if (![width, height].every(value => Number.isFinite(value) && value > 0)) throw new PdfImageError('invalidPdf')
  const target = dpi / 72
  // Keep under the per-canvas limits found on mobile Safari as well as desktop.
  const scale = Math.min(target, MAX_RASTER_SIDE / Math.max(width, height), Math.sqrt(MAX_RASTER_PIXELS / width / height))
  return { scale, reduced: scale < target }
}

const mmToPoints = (mm: number) => mm * 72 / 25.4

export function imagePageLayout(width: number, height: number, paper: PaperSize, margin: PageMargin) {
  const inset = mmToPoints(margin)
  // Fit uses 96 image pixels per inch. Fixed paper is oriented per image.
  const pageSize = paper === 'fit'
    ? [width * 0.75 + 2 * inset, height * 0.75 + 2 * inset]
    : paper === 'a4' ? [mmToPoints(210), mmToPoints(297)] : [612, 792]
  if (paper !== 'fit' && width > height) pageSize.reverse()
  const [pageWidth, pageHeight] = pageSize as [number, number]
  const scale = Math.min((pageWidth - 2 * inset) / width, (pageHeight - 2 * inset) / height)
  const drawnWidth = width * scale
  const drawnHeight = height * scale
  return {
    pageSize: [pageWidth, pageHeight] as [number, number],
    drawing: {
      x: (pageWidth - drawnWidth) / 2,
      y: (pageHeight - drawnHeight) / 2,
      width: drawnWidth,
      height: drawnHeight,
    },
  }
}
