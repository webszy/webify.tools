import type { ImageCompressionMimeType } from '../image-compression/types'

const EXTENSIONS: Record<ImageCompressionMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function targetSizeFilename(name: string, mimeType: ImageCompressionMimeType, token: string): string {
  const safeName = [...name].map(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? '_' : character).join('')
  const base = safeName.replace(/\.[^.]*$/, '').replace(/[<>:"/\\|?*]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '') || 'image'
  const safeToken = token.toLowerCase().replace(/[^a-z0-9.]+/g, '') || 'target'
  return `${base}-compressed-${safeToken}.${EXTENSIONS[mimeType]}`
}
