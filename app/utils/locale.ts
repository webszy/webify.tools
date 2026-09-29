import { isSupportedLocale, type Locale } from '../config/locales'

export function stripLocalePath(path: string): string {
  const match = path.match(/^\/([^/?#]+)(.*)$/)
  if (!match || !isSupportedLocale(match[1])) return path
  const rest = match[2] || '/'
  return rest.startsWith('/') ? rest : `/${rest}`
}

export function buildLocalePath(locale: Locale, path: string): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path
  const unprefixed = stripLocalePath(path)
  // Authentication and billing keep their existing callback and return URLs.
  if (/^\/(login|dashboard)(\/|[?#]|$)/.test(unprefixed)) return unprefixed
  return `/${locale}${unprefixed}`
}

export function switchLocalePath(path: string, locale: Locale): string {
  return buildLocalePath(locale, path)
}
