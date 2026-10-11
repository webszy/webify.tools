export const supportedLocales = [
  { code: 'en', name: 'English', htmlLang: 'en' },
  { code: 'zh-cn', name: '简体中文', htmlLang: 'zh-CN' },
  { code: 'zh-tw', name: '繁體中文', htmlLang: 'zh-TW' },
  { code: 'ja', name: '日本語', htmlLang: 'ja' },
  { code: 'es', name: 'Español', htmlLang: 'es' },
] as const

export type Locale = typeof supportedLocales[number]['code']
export const defaultLocale: Locale = 'en'

export function isSupportedLocale(value: unknown): value is Locale {
  return supportedLocales.some(locale => locale.code === value)
}
