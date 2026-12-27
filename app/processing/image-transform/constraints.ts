export const canvasLimits = { maxDimension: 32767, maxPixels: 64 * 1024 * 1024 } as const
export const transformEncoderQuality = 0.92

// Major brands recognized by the pinned heic-decode single-image entry point.
// A brand classifies the container. Only successful decoding establishes readiness.
export const heifFormats = [
  { mimeType: 'image/heic', brands: ['heic', 'heix'] },
  { mimeType: 'image/heif', brands: ['mif1'] },
  { mimeType: 'image/heic-sequence', brands: ['hevc', 'hevx'] },
  { mimeType: 'image/heif-sequence', brands: ['msf1'] },
] as const
export const heifAccept = [...heifFormats.map(format => format.mimeType), '.heic', '.heif'].join(',')

export function heifContainerType(header: ArrayBuffer) {
  const bytes = new Uint8Array(header)
  if (bytes.length < 12 || String.fromCharCode(...bytes.subarray(4, 8)) !== 'ftyp') return
  const majorBrand = String.fromCharCode(...bytes.subarray(8, 12))
  return heifFormats.find(format => format.brands.some(brand => brand === majorBrand))?.mimeType
}
