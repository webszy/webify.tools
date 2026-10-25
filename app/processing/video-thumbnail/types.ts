import type { CropRect } from '../image-crop/geometry'

export type ThumbnailFormat = 'png' | 'jpg'
export type ThumbnailAspect = 'original' | '16:9' | '9:16' | '1:1'
export type ThumbnailTextPosition = 'top' | 'center' | 'bottom'
export type ThumbnailTextColor = 'white' | 'black'
export type ThumbnailTextSize = 'small' | 'medium' | 'large'

export interface ThumbnailTitle {
  enabled: boolean
  /** Plain text only; it is measured and drawn, never parsed as markup. */
  text: string
  position: ThumbnailTextPosition
  color: ThumbnailTextColor
  size: ThumbnailTextSize
}

/**
 * Everything that decides the picture. `crop` is in selected-frame pixels, so it
 * is the single source of truth for the preview and the export alike.
 */
export interface ThumbnailSettings {
  aspect: ThumbnailAspect
  crop: CropRect
  title: ThumbnailTitle
}

export interface ThumbnailSize {
  width: number
  height: number
}

export interface EncodedThumbnail extends ThumbnailSize {
  blob: Blob
  mimeType: 'image/png' | 'image/jpeg'
}
