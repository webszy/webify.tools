import { defaultLocale, isSupportedLocale, type Locale } from '~/config/locales'
import { migrateLegacyPublicPath } from '~/utils/legacy-document-redirects'
import { localeCookieName, localeCookieOptions } from '~/utils/locale-cookie'
import { buildLocalePath, normalizePublicPath } from '~/utils/locale'

export default defineNuxtRouteMiddleware(async (to) => {
  const routeLocale = to.params.locale ?? defaultLocale
  if (to.meta.localeRoute && !isSupportedLocale(routeLocale)) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
  }
  const migrated = migrateLegacyPublicPath(to.fullPath)
  const localized = to.meta.legacyLocaleRedirect ? buildLocalePath(defaultLocale, migrated) : migrated
  const canonicalPath = to.meta.localeRoute || to.meta.legacyLocaleRedirect ? normalizePublicPath(localized) : localized
  if (canonicalPath !== to.fullPath) {
    return navigateTo(canonicalPath, { redirectCode: 301, replace: true })
  }

  const localeCookie = useCookie<string | null>(localeCookieName, localeCookieOptions)
  let locale: Locale = defaultLocale
  if (to.meta.localeRoute && isSupportedLocale(routeLocale)) {
    locale = routeLocale
    if (!useAgentMode().isAgentMode.value) localeCookie.value = locale
  }
  else if (!to.meta.localeRoute && isSupportedLocale(localeCookie.value)) {
    locale = localeCookie.value
  }
  await ensureLocaleMessages(locale)
})
