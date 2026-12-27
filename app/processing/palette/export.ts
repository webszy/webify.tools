import type { PaletteColor } from './colors'
import { exportFormats, palettePngLayout } from './constraints'

export { exportFormats }
export type ExportFormat = typeof exportFormats[number]

export function paletteFilename(name: string, format: ExportFormat) {
  const basename = name.replace(/\.[^.]*$/, '').replace(/[<>:"/\\|?*]/g, '_')
  const clean = Array.from(basename, character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? '_' : character)
    .slice(0, 60).join('').replace(/^[.\s]+|[.\s]+$/g, '')
  return `palette-${clean || 'image'}.${format}`
}

export function paletteCss(colors: readonly PaletteColor[]) {
  return `:root {\n${colors.map((color, index) => `  --palette-${index + 1}: ${color.hex};`).join('\n')}\n}\n`
}

export function paletteJson(colors: readonly PaletteColor[]) {
  return JSON.stringify({ colors, dominantColor: colors[0] ?? null }, null, 2) + '\n'
}

export async function paletteBlob(colors: readonly PaletteColor[], format: ExportFormat): Promise<Blob> {
  if (format === 'css') return new Blob([paletteCss(colors)], { type: 'text/css;charset=utf-8' })
  if (format === 'json') return new Blob([paletteJson(colors)], { type: 'application/json' })

  const canvas = document.createElement('canvas')
  canvas.width = palettePngLayout.width
  canvas.height = palettePngLayout.height
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is unavailable')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.font = '600 16px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const { inset, top, swatchHeight } = palettePngLayout
    const width = (canvas.width - inset * 2) / colors.length
    colors.forEach((color, index) => {
      const x = Math.round(inset + index * width)
      const right = Math.round(inset + (index + 1) * width)
      ctx.fillStyle = color.hex
      ctx.fillRect(x, top, right - x, swatchHeight)
      ctx.fillStyle = '#1e293b'
      ctx.fillText(color.hex.toUpperCase(), (x + right) / 2, 191)
    })
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob?.size && blob.type === 'image/png' ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png')
    })
  }
  finally {
    canvas.width = 0
    canvas.height = 0
  }
}
