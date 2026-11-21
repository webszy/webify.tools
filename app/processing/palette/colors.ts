export const colorCounts = [4, 6, 8, 12] as const
export const colorFormats = ['hex', 'rgb', 'hsl'] as const
export type ColorCount = typeof colorCounts[number]
export type ColorFormat = typeof colorFormats[number]

export interface PaletteColor {
  hex: string
  rgb: { r: number, g: number, b: number }
  hsl: { h: number, s: number, l: number }
}

export function formatColor(color: PaletteColor, format: ColorFormat) {
  if (format === 'hex') return color.hex
  if (format === 'rgb') return `rgb(${color.rgb.r}, ${color.rgb.g}, ${color.rgb.b})`
  return `hsl(${color.hsl.h}, ${color.hsl.s}%, ${color.hsl.l}%)`
}

export function inkColor({ rgb }: PaletteColor): '#fff' | '#000' {
  const linear = (channel: number) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  const luminance = linear(rgb.r) * 0.2126 + linear(rgb.g) * 0.7152 + linear(rgb.b) * 0.0722
  return luminance > 0.179 ? '#000' : '#fff'
}
