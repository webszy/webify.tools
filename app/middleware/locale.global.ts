import { defaultLocale, isSupportedLocale } from '~/config/locales'
import { buildLocalePath } from '~/utils/locale'

export default defineNuxtRouteMiddleware((to) => {
  if (to.meta.legacyLocaleRedirect) {
    return navigateTo(buildLocalePath(defaultLocale, to.fullPath), { redirectCode: 301, replace: true })
  }
  if (to.meta.localeRoute && !isSupportedLocale(to.params.locale)) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
  }
})
