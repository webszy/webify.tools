import { supportedLocales, type Locale } from '../config/locales'
import { buildLocalePath, stripLocalePath } from './locale'

/** Canonical URLs omit query strings, hashes, and non-home trailing slashes. */
export function pageCanonicalUrl(siteUrl: string, locale: Locale, path: string, localeRoute: boolean): string {
  const pathname = path.split(/[?#]/)[0] || '/'
  if (localeRoute) return absoluteLocaleUrl(siteUrl, locale, stripLocalePath(pathname))
  return new URL(pathname === '/' ? '/' : pathname.replace(/\/$/, ''), siteUrl).href
}

export function absoluteLocaleUrl(siteUrl: string, locale: Locale, path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  const suffix = normalized === '/' ? '/' : normalized.replace(/\/$/, '')
  return new URL(buildLocalePath(locale, suffix), siteUrl).href
}

export function localeAlternates(siteUrl: string, path: string) {
  return [
    ...supportedLocales.map(locale => ({
      hreflang: locale.htmlLang,
      href: absoluteLocaleUrl(siteUrl, locale.code, path),
    })),
    { hreflang: 'x-default', href: absoluteLocaleUrl(siteUrl, 'en', path) },
  ]
}
