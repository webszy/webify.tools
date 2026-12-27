import { BLACK_WHITE_MAX_BYTES, inspectBlackAndWhiteFile } from '../black-and-white/image'
import { ProcessingError } from '../errors'
import { openCompressionImage } from '../image-compression/image'
import type { ColorCount, PaletteColor } from './colors'
import { SAMPLE_SIDE, WHITE_THRESHOLD } from './constraints'

export const PALETTE_MAX_BYTES = BLACK_WHITE_MAX_BYTES
export const PALETTE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'

export async function readPaletteImage(file: File, signal: AbortSignal) {
  const { mimeType } = await inspectBlackAndWhiteFile(file, signal)
  if (typeof Image === 'undefined') throw new ProcessingError('processing-failed', 'unsupportedBrowser')
  const image = await openCompressionImage(file, signal)
  const canvas = document.createElement('canvas')
  try {
    const scale = Math.min(1, SAMPLE_SIDE / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new ProcessingError('processing-failed', 'unsupportedBrowser')
    // Pick source pixels without introducing intermediate colors at hard edges.
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(image.image, 0, 0, canvas.width, canvas.height)
    return { mimeType, width: image.width, height: image.height, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) }
  }
  finally {
    image.dispose()
    canvas.width = 0
    canvas.height = 0
  }
}

/** Pack real colors with an opacity weight. Black/white backgrounds are never composited into the sample. */
export function weightedPixels(pixels: Uint8ClampedArray, ignoreWhite: boolean) {
  const weights = new Map<number, number>()
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const red = pixels[offset]!, green = pixels[offset + 1]!, blue = pixels[offset + 2]!, alpha = pixels[offset + 3]!
    if (!alpha || (ignoreWhite && red >= WHITE_THRESHOLD && green >= WHITE_THRESHOLD && blue >= WHITE_THRESHOLD)) continue
    const rgb = (red << 16) | (green << 8) | blue
    weights.set(rgb, (weights.get(rgb) ?? 0) + alpha)
  }
  if (!weights.size) return null
  // Four samples per opaque pixel at most, and at least one per visible color.
  const histogram = [...weights].map(([rgb, weight]) => ({ rgb, copies: Math.max(1, Math.round(weight / 64)) }))
  const count = histogram.reduce((sum, entry) => sum + entry.copies, 0)
  const width = Math.min(256, count)
  const height = Math.ceil(count / width)
  const data = new Uint8ClampedArray(width * height * 4)
  let offset = 0
  for (const { rgb, copies } of histogram) {
    for (let index = 0; index < copies; index++) {
      data[offset++] = rgb >> 16
      data[offset++] = (rgb >> 8) & 255
      data[offset++] = rgb & 255
      data[offset++] = 255
    }
  }
  return { data, width, height }
}

export async function extractPalette(image: ImageData, count: ColorCount, ignoreWhite: boolean, signal: AbortSignal): Promise<PaletteColor[]> {
  signal.throwIfAborted()
  const weighted = weightedPixels(image.data, ignoreWhite)
  if (!weighted) return []
  const { getPalette } = await import('colorthief')
  signal.throwIfAborted()
  const palette = await getPalette(new ImageData(weighted.data, weighted.width, weighted.height), {
    colorCount: count, quality: 1, colorSpace: 'oklch', gamut: 'srgb', alphaThreshold: 1, ignoreWhite: false, signal,
  })
  signal.throwIfAborted()
  const colors = [...(palette ?? [])].sort((a, b) => b.population - a.population || a.hex().localeCompare(b.hex(), 'en'))
  const unique = new Map<string, PaletteColor>()
  for (const color of colors) {
    const hex = color.hex().toLowerCase()
    if (!unique.has(hex)) unique.set(hex, { hex, rgb: color.rgb(), hsl: color.hsl() })
  }
  return [...unique.values()].slice(0, count)
}
