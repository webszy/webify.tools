/** Display-only sources; the caller owns their lifetime. */
export interface PreviewImage {
  id?: string | number
  src: string
  alt?: string
  label?: string
  meta?: string
}
