import { createZipArchive, type ZipEntry } from '../../utils/zip'
import {
  FaviconError, iconBackground, iconPlacement, iconSizes, opaqueColor,
  type IconFilename, type IconKind, type IconSettings, type ManifestSettings,
} from './model'
import type { FaviconSource } from './source'

type PngAssets = Record<IconFilename, Blob>

export interface FaviconAssets {
  png: PngAssets
  ico: Blob
}

const ICO_SIZES = [16, 32, 48] as const

function encodePng(canvas: HTMLCanvasElement, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
    }
    const abort = () => {
      cleanup()
      reject(signal.reason)
    }
    const timeout = setTimeout(() => {
      cleanup()
      reject(new FaviconError('output'))
    }, 15_000)
    signal.addEventListener('abort', abort, { once: true })
    try {
      canvas.toBlob((blob) => {
        cleanup()
        if (!blob?.size || blob.type !== 'image/png') reject(new FaviconError('output'))
        else resolve(blob)
      }, 'image/png')
    }
    catch (cause) {
      cleanup()
      reject(cause)
    }
  })
}

function drawIcon(source: FaviconSource, canvas: HTMLCanvasElement, settings: IconSettings, kind: IconKind) {
  const size = canvas.width
  const layout = iconPlacement(source.width, source.height, size, settings, kind)
  const drawing = canvas.getContext('2d')
  if (!drawing) throw new FaviconError('output')
  const background = iconBackground(settings, kind)
  if (background) {
    drawing.fillStyle = background
    drawing.fillRect(0, 0, size, size)
  }
  const left = Math.max(layout.inset, layout.x)
  const top = Math.max(layout.inset, layout.y)
  const width = Math.min(layout.side, layout.width)
  const height = Math.min(layout.side, layout.height)
  const sourceScaleX = source.width / layout.width
  const sourceScaleY = source.height / layout.height
  drawing.imageSmoothingEnabled = true
  drawing.imageSmoothingQuality = 'high'
  drawing.drawImage(source.image, (left - layout.x) * sourceScaleX, (top - layout.y) * sourceScaleY,
    width * sourceScaleX, height * sourceScaleY, left, top, width, height)
}

async function renderPng(source: FaviconSource, size: number, settings: IconSettings, kind: IconKind, signal: AbortSignal) {
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const sample = size <= 48 ? document.createElement('canvas') : canvas
  try {
    if (sample !== canvas) sample.width = sample.height = size * 4
    drawIcon(source, sample, settings, kind)
    if (sample !== canvas) {
      const drawing = canvas.getContext('2d')
      if (!drawing) throw new FaviconError('output')
      drawing.imageSmoothingQuality = 'high'
      drawing.drawImage(sample, 0, 0, size, size)
      const { encode } = await import('fast-png')
      signal.throwIfAborted()
      const { data } = drawing.getImageData(0, 0, size, size)
      return new Blob([new Uint8Array(encode({ width: size, height: size, channels: 4, data }))], { type: 'image/png' })
    }
    return await encodePng(canvas, signal)
  }
  finally {
    sample.width = sample.height = 0
    if (sample !== canvas) canvas.width = canvas.height = 0
  }
}

function createIco(frames: readonly [Blob, Blob, Blob]): Blob {
  const header = new Uint8Array(6 + frames.length * 16)
  const view = new DataView(header.buffer)
  view.setUint16(2, 1, true)
  view.setUint16(4, frames.length, true)
  let offset = header.length
  for (const [index, frame] of frames.entries()) {
    const entry = 6 + index * 16
    const size = ICO_SIZES[index]!
    view.setUint8(entry, size)
    view.setUint8(entry + 1, size)
    view.setUint16(entry + 4, 1, true)
    view.setUint16(entry + 6, 32, true)
    view.setUint32(entry + 8, frame.size, true)
    view.setUint32(entry + 12, offset, true)
    offset += frame.size
  }
  return new Blob([header, ...frames], { type: 'image/x-icon' })
}

export async function renderFaviconAssets(source: FaviconSource, settings: IconSettings, signal: AbortSignal): Promise<FaviconAssets> {
  const targets = Object.entries(iconSizes) as [IconFilename, number][]
  const [entries, size48] = await Promise.all([
    Promise.all(targets.map(async ([name, size]) => {
      const kind = name === 'apple-touch-icon.png' ? 'apple' : name === 'android-chrome-maskable-512x512.png' ? 'maskable' : 'regular'
      return [name, await renderPng(source, size, settings, kind, signal)] as const
    })),
    renderPng(source, 48, settings, 'regular', signal),
  ])
  signal.throwIfAborted()
  const png = Object.fromEntries(entries) as PngAssets
  return { png, ico: createIco([png['favicon-16x16.png'], png['favicon-32x32.png'], size48]) }
}

export function faviconManifest(settings: ManifestSettings) {
  const icons = (Object.keys(iconSizes) as IconFilename[]).filter(name => name.startsWith('android-')).map(src => ({
    src, sizes: `${iconSizes[src]}x${iconSizes[src]}`, type: 'image/png',
    purpose: src === 'android-chrome-maskable-512x512.png' ? 'maskable' : 'any',
  }))
  return `${JSON.stringify({
    name: settings.name,
    short_name: settings.shortName,
    icons,
    theme_color: opaqueColor(settings.themeColor),
    background_color: opaqueColor(settings.backgroundColor),
  }, null, 2)}\n`
}

export function faviconHtml(hasSvg: boolean) {
  return [
    '<link rel="icon" href="/favicon.ico" type="image/x-icon">',
    '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
    '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
    ...(hasSvg ? ['<link rel="icon" type="image/svg+xml" sizes="any" href="/favicon.svg">'] : []),
    '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
    '<link rel="manifest" href="/site.webmanifest">',
  ].join('\n') + '\n'
}

export function htmlAsset(html: string) {
  return new Blob([html], { type: 'text/html;charset=utf-8' })
}

export async function exportFaviconZip(assets: FaviconAssets, html: string, manifest: string, vector: Blob | null, signal: AbortSignal) {
  const entries: ZipEntry[] = [
    { name: 'favicon.ico', blob: assets.ico },
    ...Object.entries(assets.png).map(([name, blob]) => ({ name, blob })),
    { name: 'site.webmanifest', blob: new Blob([manifest], { type: 'application/manifest+json;charset=utf-8' }) },
    { name: 'favicon.html', blob: htmlAsset(html) },
  ]
  if (vector) entries.push({ name: 'favicon.svg', blob: vector })
  return createZipArchive(entries, signal)
}
