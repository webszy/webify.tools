import { supportedLocales } from '../config/locales'

const legacyPdfPath = new RegExp(`^(/?(?:${supportedLocales.map(locale => locale.code).join('|')})?/)?pdf-tools(?=/|$|[?#])`)

/** Rewrite an old PDF Tools path, keeping its locale, query, and hash. */
export function migrateLegacyDocumentPath(path: string): string {
  return path.replace(legacyPdfPath, (_match, prefix: string | undefined) => `${prefix ?? '/'}document-tools`)
}

/** Permanent route rules that move the old PDF Tools URLs onto Document Tools. */
export function legacyDocumentRedirectRules(): Record<string, { redirect: { to: string, statusCode: 301 } }> {
  const prefixes = ['', ...supportedLocales.map(locale => `/${locale.code}`)]
  return Object.fromEntries(prefixes.flatMap(prefix => [
    [`${prefix}/pdf-tools`, { redirect: { to: `${prefix}/document-tools`, statusCode: 301 as const } }],
    [`${prefix}/pdf-tools/**`, { redirect: { to: `${prefix}/document-tools/**`, statusCode: 301 as const } }],
  ]))
}
