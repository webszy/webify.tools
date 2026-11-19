import { defaultLocale, isSupportedLocale, supportedLocales, type Locale } from '~/config/locales'
import { localeCookieName, localeCookieOptions } from '~/utils/locale-cookie'
import { knownPublicPaths } from '~/utils/public-paths'
import { buildLocalePath, stripLocalePath, switchLocalePath } from '~/utils/locale'

export function useLocaleRoute() {
  const route = useRoute()
  const localeCookie = useCookie<string | null>(localeCookieName, localeCookieOptions)
  const locale = computed<Locale>(() => {
    if (isSupportedLocale(route.params.locale)) return route.params.locale
    if (route.meta.localeRoute) return defaultLocale
    if (isSupportedLocale(localeCookie.value)) return localeCookie.value
    return defaultLocale
  })
  const currentLanguage = computed(() => supportedLocales.find(item => item.code === locale.value)!)
  const unprefixedPath = computed(() => stripLocalePath(route.path))
  const localePath = (path: string) => buildLocalePath(locale.value, path)
  const switchLanguagePath = (next: Locale) => switchLocalePath(route.fullPath, next, knownPublicPaths)
  return { locale, currentLanguage, unprefixedPath, localePath, switchLanguagePath }
}
