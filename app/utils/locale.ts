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

export function switchLocalePath(path: string, locale: Locale, knownPaths?: readonly string[]): string {
  const hashIndex = path.indexOf('#')
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : ''
  const beforeHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path
  const queryIndex = beforeHash.indexOf('?')
  const query = queryIndex >= 0 ? beforeHash.slice(queryIndex) : ''
  const pathname = queryIndex >= 0 ? beforeHash.slice(0, queryIndex) : beforeHash
  let target = stripLocalePath(pathname || '/')
  if (knownPaths && !/^\/(login|dashboard)(\/|$)/.test(target)) {
    const normalize = (value: string) => value.length > 1 ? value.replace(/\/$/, '') : value
    const known = new Set(knownPaths.map(normalize))
    const normalized = normalize(target)
    if (!known.has(normalized)) {
      const parts = normalized.split('/').filter(Boolean)
      const category = parts.length >= 2 ? `/${parts[0]}` : ''
      target = category && known.has(category) ? category : '/'
    }
  }
  return `${buildLocalePath(locale, target)}${query}${hash}`
}
