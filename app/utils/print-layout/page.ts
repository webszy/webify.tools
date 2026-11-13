import type { PrintLayoutOptions } from './types'

type PageGeometryOptions = Pick<PrintLayoutOptions, 'paper' | 'orientation' | 'marginMm'>

interface PageGeometry {
  widthMm: number
  heightMm: number
  contentRect: {
    xMm: number
    yMm: number
    widthMm: number
    heightMm: number
  }
}

/** Internal A4 geometry in millimeters, from the paper's top-left corner. */
export function getPageGeometry(options: PageGeometryOptions): PageGeometry {
  const { paper, orientation, marginMm } = options
  if (paper !== 'A4') {
    throw new RangeError('paper must be "A4".')
  }
  if (orientation !== 'portrait' && orientation !== 'landscape') {
    throw new RangeError('orientation must be "portrait" or "landscape".')
  }
  if (!Number.isFinite(marginMm) || marginMm < 0) {
    throw new RangeError('marginMm must be a finite, non-negative number.')
  }

  const widthMm = orientation === 'portrait' ? 210 : 297
  const heightMm = orientation === 'portrait' ? 297 : 210
  if (marginMm >= Math.min(widthMm, heightMm) / 2) {
    throw new RangeError('marginMm must leave a positive content width and height.')
  }

  return {
    widthMm,
    heightMm,
    contentRect: {
      xMm: marginMm,
      yMm: marginMm,
      widthMm: widthMm - 2 * marginMm,
      heightMm: heightMm - 2 * marginMm,
    },
  }
}
