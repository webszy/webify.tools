import { getPageGeometry } from './page'
import type { PrintLayoutItem, PrintLayoutOptions, PrintLayoutResult } from './types'

type FixedGridOptions = Extract<PrintLayoutOptions, { mode: 'grid' }>

/** Internal grid calculation; the public entry point validates images and gapMm. */
export function calculateFixedGridLayout(options: FixedGridOptions): PrintLayoutResult {
  const { images, grid, gapMm } = options
  if (![1, 2, 4, 6].includes(grid)) {
    throw new RangeError('grid must be 1, 2, 4, or 6 images per page.')
  }
  const page = getPageGeometry(options)
  const { contentRect } = page
  const columns = options.orientation === 'portrait'
    ? { 1: 1, 2: 1, 4: 2, 6: 2 }[grid]
    : { 1: 1, 2: 2, 4: 2, 6: 3 }[grid]
  const rows = grid / columns
  const cellWidthMm = (contentRect.widthMm - (columns - 1) * gapMm) / columns
  const cellHeightMm = (contentRect.heightMm - (rows - 1) * gapMm) / rows
  if (!Number.isFinite(cellWidthMm) || cellWidthMm <= 0 || !Number.isFinite(cellHeightMm) || cellHeightMm <= 0) {
    throw new RangeError('gapMm must leave a positive grid cell width and height.')
  }

  const result: PrintLayoutResult = { pages: [] }
  for (let start = 0; start < images.length; start += grid) {
    const items: PrintLayoutItem[] = []
    const end = Math.min(start + grid, images.length)
    for (let index = start; index < end; index++) {
      const image = images[index]!
      const slot = index - start
      const cellXmm = contentRect.xMm + (slot % columns) * (cellWidthMm + gapMm)
      const cellYmm = contentRect.yMm + Math.floor(slot / columns) * (cellHeightMm + gapMm)
      const swapped = image.rotation === 90 || image.rotation === 270
      const effectiveWidth = swapped ? image.heightPx : image.widthPx
      const effectiveHeight = swapped ? image.widthPx : image.heightPx
      const scale = Math.min(cellWidthMm / effectiveWidth, cellHeightMm / effectiveHeight)
      // A product can exceed its limiting cell edge by one floating-point ULP.
      const widthMm = Math.min(cellWidthMm, effectiveWidth * scale)
      const heightMm = Math.min(cellHeightMm, effectiveHeight * scale)
      items.push({
        imageId: image.id,
        xMm: cellXmm + (cellWidthMm - widthMm) / 2,
        yMm: cellYmm + (cellHeightMm - heightMm) / 2,
        widthMm,
        heightMm,
        rotation: image.rotation,
      })
    }
    result.pages.push({ widthMm: page.widthMm, heightMm: page.heightMm, items })
  }
  return result
}
