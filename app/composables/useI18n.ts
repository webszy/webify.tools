import { en, type Messages } from '~/i18n/en'
import { defaultLocale, type Locale } from '~/config/locales'
import { fill, lookup, pluralForm, type TranslateVars } from '~/i18n/translate'

const loaders: Record<Exclude<Locale, 'en'>, () => Promise<{ messages: Messages }>> = {
  'zh-cn': () => import('~/i18n/zh-cn'),
  'zh-tw': () => import('~/i18n/zh-tw'),
  ja: () => import('~/i18n/ja'),
  es: () => import('~/i18n/es'),
}

function readString(catalog: Messages, path: string, vars?: TranslateVars): string | undefined {
  const value = lookup(catalog, path)
  if (typeof value === 'string') return fill(value, vars)
  if (value && typeof value === 'object' && 'other' in value && typeof (value as { other?: unknown }).other === 'string') {
    if (import.meta.dev) console.warn(`[i18n] plural key used without a count: ${path}`)
    return fill((value as { other: string }).other, vars)
  }
  return undefined
}

export async function ensureLocaleMessages(locale: Locale) {
  const extra = useState<Messages | null>('i18n-extra', () => null)
  const loaded = useState<Locale | null>('i18n-loaded', () => null)
  if (locale === 'en') {
    extra.value = null
    loaded.value = 'en'
    return
  }
  if (loaded.value === locale && extra.value) return
  const module = await loaders[locale]()
  extra.value = module.messages
  loaded.value = locale
}

export function useI18n() {
  const { locale, currentLanguage, localePath, switchLanguagePath, unprefixedPath } = useLocaleRoute()
  const extra = useState<Messages | null>('i18n-extra', () => null)
  const loaded = useState<Locale | null>('i18n-loaded', () => null)
  const messages = computed(() => loaded.value === locale.value && locale.value !== defaultLocale && extra.value ? extra.value : en)
  const htmlLang = computed(() => currentLanguage.value.htmlLang)

  if (import.meta.client) {
    watch(locale, (value) => { void ensureLocaleMessages(value) })
  }

  function t(path: string, vars?: TranslateVars): string {
    const translated = readString(messages.value, path, vars)
    if (translated != null) return translated
    if (import.meta.dev) console.warn(`[i18n] missing ${path}`)
    return readString(en, path, vars) ?? ''
  }

  function tp(path: string, count: number, vars?: TranslateVars): string {
    const form = pluralForm(locale.value, count)
    const pick = (catalog: Messages) => {
      const value = lookup(catalog, path)
      if (!value || typeof value !== 'object') return undefined
      const bag = value as { one?: string, other?: string }
      const template = bag[form] ?? bag.other
      return typeof template === 'string' ? fill(template, { ...vars, count }) : undefined
    }
    const translated = pick(messages.value)
    if (translated != null) return translated
    if (import.meta.dev) console.warn(`[i18n] missing plural ${path}`)
    return pick(en) ?? ''
  }

  return { t, tp, locale, messages, htmlLang, localePath, switchLanguagePath, unprefixedPath, currentLanguage }
}
