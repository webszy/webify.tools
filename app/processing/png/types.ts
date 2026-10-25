export interface PngInfo {
  width: number
  height: number
  bitDepth: number
  colorType: number
  hasAlphaChannel: boolean
  hasTransparencyChunk: boolean
  isAnimated: boolean
}

export interface RgbImageData {
  width: number
  height: number
  data: Uint8Array
}

export interface PngValidationResult {
  valid: boolean
  width: number
  height: number
  bitDepth: number
  colorType: number
  hasTransparency: boolean
  errors: string[]
}
