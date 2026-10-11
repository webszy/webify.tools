import { localeAlternates, absoluteLocaleUrl } from '~/utils/locale-seo'
import { stripLocalePath } from '~/utils/locale'

export function usePageSeo(options: {
  title: MaybeRefOrGetter<string>
  description?: MaybeRefOrGetter<string>
  robots?: MaybeRefOrGetter<string | undefined>
}) {
  useSeoMeta({
    title: () => toValue(options.title),
    description: options.description ? () => toValue(options.description) : undefined,
    robots: options.robots ? () => toValue(options.robots) : undefined,
  })
  useHead({ titleTemplate: '%s' })
}

/** Self canonical and hreflang for locale-prefixed public routes only. */
export function useLocaleHead() {
  const route = useRoute()
  const config = useRuntimeConfig()
  const { locale, htmlLang } = useI18n()
  useHead(() => {
    if (!route.meta.localeRoute) return { htmlAttrs: { lang: htmlLang.value } }
    const path = stripLocalePath(route.path)
    const siteUrl = config.public.siteUrl
    return {
      htmlAttrs: { lang: htmlLang.value },
      link: [
        { rel: 'canonical' as const, href: absoluteLocaleUrl(siteUrl, locale.value, path) },
        ...localeAlternates(siteUrl, path).map(alternate => ({
          rel: 'alternate' as const,
          hreflang: alternate.hreflang,
          href: alternate.href,
        })),
      ],
    }
  })
}
