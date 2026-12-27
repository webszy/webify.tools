import type { ImageCompressionMimeType } from '../image-compression/types'

export const MAX_CROP_DIMENSION = 32767
export const MAX_CROP_PIXELS = 64 * 1024 * 1024
export const MIN_CROP_EDGE = 8

export const cropRatios = [
  { id: 'free', label: 'pages.crop.free', mark: 'free', aspect: null },
  { id: 'square', label: 'pages.crop.square', mark: 'square', aspect: 1 },
  { id: 'fourThree', label: 'pages.crop.fourThree', mark: 'landscape', aspect: 4 / 3 },
  { id: 'sixteenNine', label: 'pages.crop.sixteenNine', mark: 'wide', aspect: 16 / 9 },
  { id: 'nineSixteen', label: 'pages.crop.nineSixteen', mark: 'portrait', aspect: 9 / 16 },
] as const

export const cropFormats = [
  { id: 'png', label: 'pages.crop.png', mimeType: 'image/png' },
  { id: 'jpg', label: 'pages.crop.jpg', mimeType: 'image/jpeg' },
  { id: 'webp', label: 'pages.crop.webp', mimeType: 'image/webp' },
] as const satisfies readonly { id: string, label: string, mimeType: ImageCompressionMimeType }[]

export const cropQuality = { min: 1, max: 100, step: 1, default: 90 } as const
