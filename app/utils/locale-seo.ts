import { supportedLocales, type Locale } from '../config/locales'

export function absoluteLocaleUrl(siteUrl: string, locale: Locale, path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  const suffix = normalized === '/' ? '/' : normalized.replace(/\/$/, '')
  return new URL(`/${locale}${suffix === '/' ? '/' : suffix}`, siteUrl).href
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
