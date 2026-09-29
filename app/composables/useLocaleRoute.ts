import { defaultLocale, isSupportedLocale, supportedLocales, type Locale } from '~/config/locales'
import { buildLocalePath, stripLocalePath, switchLocalePath } from '~/utils/locale'

export function useLocaleRoute() {
  const route = useRoute()
  const locale = computed(() => isSupportedLocale(route.params.locale) ? route.params.locale : defaultLocale)
  const currentLanguage = computed(() => supportedLocales.find(item => item.code === locale.value)!)
  const unprefixedPath = computed(() => stripLocalePath(route.path))
  const localePath = (path: string) => buildLocalePath(locale.value, path)
  const switchLanguagePath = (next: Locale) => switchLocalePath(route.fullPath, next)
  return { locale, currentLanguage, unprefixedPath, localePath, switchLanguagePath }
}
