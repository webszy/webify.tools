import { defaultLocale, isSupportedLocale, supportedLocales } from '../config/locales'
import { tools } from '../data/tools'
import { stripLocalePath } from './locale'

const slimdeerPath = tools.find(tool => tool.id === 'compress-image-with-pngdeer')!.url

export const legacyToolRedirects = [
  { path: '/video-tools/extract-video-frames', target: tools.find(tool => tool.id === 'video-frame-extractor')!.url },
  { path: '/metadata-tools/remove-metadata', target: tools.find(tool => tool.id === 'remove-metadata')!.url },
  { path: '/image-tools/compress-image-with-pngdeer', target: slimdeerPath },
  { path: '/compress-image-with-pngdeer', target: slimdeerPath },
]

const legacyPdfPath = new RegExp(`^(/?(?:${supportedLocales.map(locale => locale.code).join('|')})?/)?pdf-tools(?=/|$|[?#])`)

/** Rewrite an old PDF Tools path, keeping its locale, query, and hash. */
export function migrateLegacyDocumentPath(path: string): string {
  return path.replace(legacyPdfPath, (_match, prefix: string | undefined) => `${prefix ?? '/'}document-tools`)
}

/** Resolve saved tool aliases before adding a locale, avoiding a redirect chain. */
export function migrateLegacyPublicPath(path: string): string {
  const migrated = migrateLegacyDocumentPath(path)
  const [, pathname = '/', suffix = ''] = migrated.match(/^([^?#]*)(.*)$/) || []
  const publicPath = stripLocalePath(pathname).replace(/\/+$/, '') || '/'
  const redirect = legacyToolRedirects.find(item => item.path === publicPath)
  if (!redirect) return migrated
  const locale = pathname.split('/')[1]
  return `${isSupportedLocale(locale) ? `/${locale}` : ''}${redirect.target}${suffix}`
}

/** Resolve old public URLs at the server before rendering or locale normalization. */
export function legacyPublicRedirectRules(): Record<string, { redirect: { to: string, statusCode: 301 } }> {
  const prefixes = ['', ...supportedLocales.map(locale => `/${locale.code}`)]
  const documentTools = tools.filter(tool => tool.category === 'document-tools' && tool.url.startsWith('/document-tools/'))
  return Object.fromEntries(prefixes.flatMap(prefix => [
    ...legacyToolRedirects.map(({ path, target }) => [
      `${prefix}${path}`, { redirect: { to: `${prefix || `/${defaultLocale}`}${target}`, statusCode: 301 as const } },
    ]),
    [`${prefix}/pdf-tools`, { redirect: { to: `${prefix || `/${defaultLocale}`}/document-tools`, statusCode: 301 as const } }],
    [`${prefix}/pdf-tools/**`, { redirect: { to: `${prefix || `/${defaultLocale}`}/document-tools/**`, statusCode: 301 as const } }],
    ...documentTools.map(tool => [
      `${prefix}${tool.url.replace(/^\/document-tools\//, '/pdf-tools/')}/`,
      { redirect: { to: `${prefix || `/${defaultLocale}`}${tool.url}`, statusCode: 301 as const } },
    ]),
  ]))
}
