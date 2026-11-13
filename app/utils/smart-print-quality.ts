import type { PrintLayoutImage, PrintLayoutItem } from './print-layout'

export type PrintQualityLevel = 'good' | 'acceptable' | 'low' | 'veryLow'
export interface PrintImageQuality {
  dpi: number
  displayDpi: number
  level: PrintQualityLevel
}

/** Resolution advice from source pixels and the final layout box, independent of preview size and file metadata. */
export function getPrintImageQuality(source: Pick<PrintLayoutImage, 'widthPx' | 'heightPx'>, item: Pick<PrintLayoutItem, 'widthMm' | 'heightMm' | 'rotation'>): PrintImageQuality {
  if (![source.widthPx, source.heightPx].every(value => Number.isSafeInteger(value) && value > 0)
    || ![item.widthMm, item.heightMm].every(value => Number.isFinite(value) && value > 0)
    || ![0, 90, 180, 270].includes(item.rotation)) throw new RangeError('Print quality requires positive source and print dimensions and a quarter-turn rotation.')
  const swapped = item.rotation === 90 || item.rotation === 270
  const widthPx = swapped ? source.heightPx : source.widthPx
  const heightPx = swapped ? source.widthPx : source.heightPx
  const measured = Math.min(widthPx * 25.4 / item.widthMm, heightPx * 25.4 / item.heightMm)
  if (!Number.isFinite(measured)) throw new RangeError('Print dimensions must produce a finite DPI.')
  // Stabilize only floating-point roundoff at the three classification boundaries.
  const dpi = [150, 200, 300].find(boundary => Math.abs(measured - boundary) <= Number.EPSILON * boundary * 4) ?? measured
  const level = dpi >= 300 ? 'good' : dpi >= 200 ? 'acceptable' : dpi >= 150 ? 'low' : 'veryLow'
  return { dpi, displayDpi: Math.floor(dpi), level }
}
