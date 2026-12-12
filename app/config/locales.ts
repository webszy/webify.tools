export const supportedLocales = [
  { code: 'en', name: 'English', htmlLang: 'en', ogLocale: 'en_US' },
  { code: 'zh-cn', name: '简体中文', htmlLang: 'zh-CN', ogLocale: 'zh_CN' },
  { code: 'zh-tw', name: '繁體中文', htmlLang: 'zh-TW', ogLocale: 'zh_TW' },
  { code: 'ja', name: '日本語', htmlLang: 'ja', ogLocale: 'ja_JP' },
  { code: 'es', name: 'Español', htmlLang: 'es', ogLocale: 'es_ES' },
] as const

export type Locale = typeof supportedLocales[number]['code']
export const defaultLocale: Locale = 'en'

// These entry points also serve English directly at the short URL.
export const directEnglishPaths = ['/', '/save-your-paper', '/chinese-homework-printer', '/mcp']

export function isSupportedLocale(value: unknown): value is Locale {
  return supportedLocales.some(locale => locale.code === value)
}
