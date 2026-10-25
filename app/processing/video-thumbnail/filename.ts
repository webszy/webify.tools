import type { ThumbnailFormat } from './types'

const MAX_BASE_LENGTH = 80

/**
 * `original-name-thumbnail.png|jpg`.
 *
 * The base comes from the user's own file name, so control characters and path
 * separators are neutralised; it is only ever used as a download attribute,
 * never inserted as HTML.
 */
export function thumbnailFilename(name: string, format: ThumbnailFormat): string {
  const extension = format === 'png' ? 'png' : 'jpg'
  const cleaned = [...(name || '')]
    .map(character => (character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127 ? '_' : character))
    .join('')
  const base = cleaned
    .replace(/\.[^.]*$/, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, MAX_BASE_LENGTH)
    .replace(/[.\s]+$/g, '') || 'video'
  return `${base}-thumbnail.${extension}`
}
