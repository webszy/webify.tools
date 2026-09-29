export const supportedLocales = [
  { code: 'en', name: 'English' },
  { code: 'zh-cn', name: '简体中文' },
  { code: 'zh-tw', name: '繁體中文' },
  { code: 'ja', name: '日本語' },
  { code: 'es', name: 'Español' },
] as const

export type Locale = typeof supportedLocales[number]['code']
export const defaultLocale: Locale = 'en'

export function isSupportedLocale(value: unknown): value is Locale {
  return supportedLocales.some(locale => locale.code === value)
}
