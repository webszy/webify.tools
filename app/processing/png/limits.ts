import { PngError } from './errors'

export const PNG_MAX_BYTES = 10 * 1024 * 1024
export const PNG_MAX_DIMENSION = 8192
export const PNG_MAX_PIXELS = 16_000_000
export const iconBackgrounds = { white: '#FFFFFF', black: '#000000' } as const

export function assertPngBudget(width: number, height: number, byteLength: number) {
  if (!Number.isSafeInteger(byteLength) || byteLength < 0) {
    throw new PngError('invalid-rgb', 'The PNG size is invalid.')
  }
  if (byteLength > PNG_MAX_BYTES || width > PNG_MAX_DIMENSION || height > PNG_MAX_DIMENSION || width * height > PNG_MAX_PIXELS) {
    throw new PngError('too-large', 'This PNG is too large to process in the browser.')
  }
}

export function opaquePngFilename(name: string): string {
  const cleaned = [...name].map((character) => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127 ? '_' : character
  }).join('')
  const basename = cleaned
    .replace(/\.[^.]*$/, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '')
  return `${basename || 'image'}-no-alpha.png`
}
