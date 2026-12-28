import type { ColorCount, ColorFormat } from './colors'

// Data shared by the editor and its recipe without importing Canvas or ColorThief.
export const paletteDefaults = { count: 6, ignoreWhite: false, format: 'hex' } as const satisfies {
  count: ColorCount, ignoreWhite: boolean, format: ColorFormat
}
export const SAMPLE_SIDE = 160
export const WHITE_THRESHOLD = 250
export const exportFormats = ['css', 'json', 'png'] as const
export const palettePngLayout = { width: 1200, height: 220, inset: 24, top: 20, swatchHeight: 145 } as const
