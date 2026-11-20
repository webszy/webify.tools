export const FAVICON_ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg'
export const FAVICON_MAX_BYTES = 20 * 1024 * 1024
export const FAVICON_MAX_SVG_BYTES = 1024 * 1024
export const FAVICON_MAX_PIXELS = 16_000_000
export const FAVICON_MAX_SIDE = 8192
export const MASKABLE_SAFE_RADIUS = 0.4

export const iconSizes = {
  'favicon-16x16.png': 16,
  'favicon-32x32.png': 32,
  'apple-touch-icon.png': 180,
  'android-chrome-192x192.png': 192,
  'android-chrome-512x512.png': 512,
  'android-chrome-maskable-512x512.png': 512,
} as const
export type IconFilename = keyof typeof iconSizes
export type IconKind = 'regular' | 'apple' | 'maskable'

export interface IconSettings {
  fit: 'contain' | 'cover'
  padding: number
  background: 'transparent' | 'solid'
  color: string
}

export interface ManifestSettings {
  name: string
  shortName: string
  themeColor: string
  backgroundColor: string
}

export const defaultIconSettings: IconSettings = {
  fit: 'contain',
  padding: 10,
  background: 'transparent',
  color: '#ffffff',
}

export type FaviconErrorCode = 'invalid' | 'size' | 'svgSize' | 'dimensions' | 'animated' | 'svg' | 'complexSvg' | 'output' | 'clipboard'

export class FaviconError extends Error {
  constructor(readonly code: FaviconErrorCode) {
    super(code)
    this.name = 'FaviconError'
  }
}

export function opaqueColor(color: string) {
  return /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : '#ffffff'
}

export function iconBackground(settings: IconSettings, kind: IconKind) {
  if (settings.background === 'solid') return opaqueColor(settings.color)
  return kind === 'regular' ? null : '#ffffff'
}

export function iconPlacement(width: number, height: number, size: number, settings: IconSettings, kind: IconKind) {
  const padding = Number.isFinite(settings.padding) ? Math.max(0, Math.min(settings.padding, 30)) / 100 : 0.1
  const inset = size * padding
  const side = size - inset * 2
  const cover = kind === 'regular' && settings.fit === 'cover'
  const scale = kind === 'maskable'
    ? (size * MASKABLE_SAFE_RADIUS - 1) * 2 * (1 - 2 * padding) / Math.hypot(width, height)
    : side / (cover ? Math.min(width, height) : Math.max(width, height))
  const drawWidth = width * scale
  const drawHeight = height * scale
  return { x: (size - drawWidth) / 2, y: (size - drawHeight) / 2, width: drawWidth, height: drawHeight, inset, side }
}

export function assertFaviconDimensions(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) throw new FaviconError('invalid')
  if (width > FAVICON_MAX_SIDE || height > FAVICON_MAX_SIDE || width * height > FAVICON_MAX_PIXELS) {
    throw new FaviconError('dimensions')
  }
}
