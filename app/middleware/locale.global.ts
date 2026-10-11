import { defaultLocale, isSupportedLocale, type Locale } from '~/config/locales'
import { migrateLegacyDocumentPath } from '~/utils/legacy-document-redirects'
import { localeCookieName, localeCookieOptions } from '~/utils/locale-cookie'
import { buildLocalePath } from '~/utils/locale'

export default defineNuxtRouteMiddleware(async (to) => {
  const migrated = migrateLegacyDocumentPath(to.fullPath)
  if (migrated !== to.fullPath) {
    return navigateTo(migrated, { redirectCode: 301, replace: true })
  }
  if (to.meta.legacyLocaleRedirect) {
    return navigateTo(buildLocalePath(defaultLocale, to.fullPath), { redirectCode: 301, replace: true })
  }
  if (to.meta.localeRoute && !isSupportedLocale(to.params.locale)) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
  }

  const localeCookie = useCookie<string | null>(localeCookieName, localeCookieOptions)
  let locale: Locale = defaultLocale
  if (to.meta.localeRoute && isSupportedLocale(to.params.locale)) {
    locale = to.params.locale
    localeCookie.value = locale
  }
  else if (!to.meta.localeRoute && isSupportedLocale(localeCookie.value)) {
    locale = localeCookie.value
  }
  await ensureLocaleMessages(locale)
})
