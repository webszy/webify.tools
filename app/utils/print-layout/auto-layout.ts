import { getPageGeometry } from './page'
import type { PrintLayoutImage, PrintLayoutItem, PrintLayoutOptions, PrintLayoutResult } from './types'

type AutoOptions = Extract<PrintLayoutOptions, { mode: 'auto' }>
type ContentRect = ReturnType<typeof getPageGeometry>['contentRect']

/** A layout heuristic, not a DPI or text-legibility guarantee. */
const MIN_AUTO_SHORT_EDGE_MM = 45
const MAX_AUTO_IMAGES = 6
const MM_EPSILON = 1e-9
const AREA_EPSILON_MM2 = 1e-8

interface Candidate {
  items: PrintLayoutItem[]
  usedArea: number
}

/** Stable order: fewer rows first, then lexicographic row capacities. */
function createRowLayouts(): number[][] {
  const layouts: number[][] = []
  let prefixes: number[][] = [[]]
  for (let rowCount = 1; rowCount <= 3; rowCount++) {
    const next: number[][] = []
    for (const prefix of prefixes) {
      for (let count = 1; count <= 3; count++) {
        const layout = [...prefix, count]
        if (layout.reduce((sum, value) => sum + value, 0) <= MAX_AUTO_IMAGES) {
          layouts.push(layout)
          next.push(layout)
        }
      }
    }
    prefixes = next
  }
  return layouts
}

const ROW_LAYOUTS = createRowLayouts()

function effectiveAspectRatio(image: PrintLayoutImage): number {
  // The same clockwise quarter-turn rule as Fixed Grid; EXIF is already normalized.
  const swapped = image.rotation === 90 || image.rotation === 270
  return swapped ? image.heightPx / image.widthPx : image.widthPx / image.heightPx
}

function fitRows(images: readonly PrintLayoutImage[], layout: readonly number[], content: ContentRect, gapMm: number): Candidate | undefined {
  const availableHeight = content.heightMm - (layout.length - 1) * gapMm
  if (!Number.isFinite(availableHeight) || availableHeight <= 0) return

  const rows: { ratios: number[], naturalHeight: number }[] = []
  let offset = 0
  let naturalHeight = 0
  for (const count of layout) {
    const availableWidth = content.widthMm - (count - 1) * gapMm
    if (!Number.isFinite(availableWidth) || availableWidth <= 0) return
    const ratios = images.slice(offset, offset + count).map(effectiveAspectRatio)
    const height = availableWidth / ratios.reduce((sum, ratio) => sum + ratio, 0)
    rows.push({ ratios, naturalHeight: height })
    naturalHeight += height
    offset += count
  }

  const scale = Math.min(1, availableHeight / naturalHeight)
  const heights = rows.map(row => row.naturalHeight * scale)
  const totalHeight = heights.reduce((sum, height) => sum + height, 0) + (rows.length - 1) * gapMm
  let yMm = content.yMm + Math.max(0, (content.heightMm - totalHeight) / 2)
  const items: PrintLayoutItem[] = []
  let usedArea = 0
  let imageIndex = 0
  for (const [rowIndex, row] of rows.entries()) {
    const heightMm = heights[rowIndex]!
    const widths = row.ratios.map(ratio => heightMm * ratio)
    const totalWidth = widths.reduce((sum, width) => sum + width, 0) + (widths.length - 1) * gapMm
    let xMm = content.xMm + Math.max(0, (content.widthMm - totalWidth) / 2)
    for (const widthMm of widths) {
      const image = images[imageIndex++]!
      items.push({ imageId: image.id, xMm, yMm, widthMm, heightMm, rotation: image.rotation })
      usedArea += widthMm * heightMm
      xMm += widthMm + gapMm
    }
    yMm += heightMm + gapMm
  }
  return { items, usedArea }
}

/** Internal Auto calculation; images and gapMm are validated by the public entry point. */
export function calculateAutoLayout(options: AutoOptions): PrintLayoutResult {
  const page = getPageGeometry(options)
  const result: PrintLayoutResult = { pages: [] }
  let start = 0
  while (start < options.images.length) {
    const next = options.images.slice(start, start + MAX_AUTO_IMAGES)
    // One image always fits valid page geometry; unused gaps cannot prevent it.
    // This is also the maximum-size fallback when its short edge cannot reach 45mm.
    let best = fitRows(next, [1], page.contentRect, options.gapMm)!
    for (const layout of ROW_LAYOUTS) {
      const count = layout.reduce((sum, value) => sum + value, 0)
      if (count > next.length || count < best.items.length) continue
      const candidate = fitRows(next, layout, page.contentRect, options.gapMm)
      if (!candidate) continue
      // Tolerate floating-point roundoff only; an undersized image never shares a page.
      if (count > 1 && candidate.items.some(item => Math.min(item.widthMm, item.heightMm) + MM_EPSILON < MIN_AUTO_SHORT_EDGE_MM)) continue
      if (count > best.items.length || candidate.usedArea > best.usedArea + AREA_EPSILON_MM2) best = candidate
    }
    result.pages.push({ widthMm: page.widthMm, heightMm: page.heightMm, items: best.items })
    start += best.items.length
  }
  return result
}
