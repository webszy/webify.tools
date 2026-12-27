import { positiveInteger } from '../image-transform/dimensions'

export const MAX_SPRITE_BYTES = 64 * 1024 * 1024
export const MAX_PADDED_PIXELS = 4_194_304
export const NORMAL_SLIDER_STEP = 0.05

export const normalSliders = [
  { key: 'strength', min: 0, max: 8, initial: 1.5 },
  { key: 'detail', min: 0, max: 8, initial: 6 },
  { key: 'smoothing', min: 0.6, max: 8, initial: 0.6 },
  { key: 'volume', min: 0, max: 8, initial: 1.15 },
] as const

export interface SpriteSize { width: number, height: number }

export interface NormalOptions {
  strength: number
  detail: number
  smoothing: number
  volume: number
  directx: boolean
  frame_width?: number
  frame_height?: number
}

export const normalDefaults: NormalOptions = {
  strength: normalSliders[0].initial,
  detail: normalSliders[1].initial,
  smoothing: normalSliders[2].initial,
  volume: normalSliders[3].initial,
  directx: false,
}

export function exceedsPixelBudget({ width, height }: SpriteSize, smoothing: number) {
  // Upstream checks the entire image with this padding, including in sheet mode.
  // Match the Rust f32 operations so integral cutoff values round the same way.
  const pad = Math.ceil(Math.fround(3 * Math.max(Math.fround(1.15), 2 * Math.fround(smoothing)))) + 3
  return (width + 2 * pad) * (height + 2 * pad) > MAX_PADDED_PIXELS
}

export function sheetDimensions(size: SpriteSize, width: string, height: string) {
  const frame_width = positiveInteger(width)
  const frame_height = positiveInteger(height)
  if (!frame_width || !frame_height || size.width % frame_width || size.height % frame_height) return null
  return { frame_width, frame_height }
}

export function spriteDownloadName(name: string, suffix: 'normal.png' | 'color.png' | 'frames.json') {
  const base = Array.from(
    name.replace(/\.png$/i, '').replace(/[<>:"/\\|?*]/g, '_'),
    (character) => {
      const code = character.charCodeAt(0)
      const control = code < 32 || (code >= 127 && code <= 159)
      const directional = code === 0x061c || code === 0x200e || code === 0x200f
        || (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)
      return control || directional ? '_' : character
    },
  ).slice(0, 64).join('').replace(/^[.\s]+|[.\s]+$/g, '')
  return `${base || 'sprite'}_${suffix}`
}
