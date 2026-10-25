import type { ContactSheetFormat } from './types'

const MAX_BASE_LENGTH = 80

/**
 * `original-name-contact-sheet.png|jpg`.
 *
 * The name comes from the user's own file, so control characters and path
 * separators are neutralised; it is only ever used as a download attribute,
 * never inserted as HTML.
 */
export function contactSheetFilename(name: string, format: ContactSheetFormat): string {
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
  return `${base}-contact-sheet.${extension}`
}
