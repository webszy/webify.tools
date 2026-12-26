import { supportedLocales } from '~/config/locales'
import { localeAlternates, pageCanonicalUrl } from '~/utils/locale-seo'
import { stripLocalePath } from '~/utils/locale'
import { isIndexablePublicPath } from '~/utils/public-paths'

export function usePageSeo(options: {
  title: MaybeRefOrGetter<string>
  description: MaybeRefOrGetter<string>
  robots?: MaybeRefOrGetter<string | undefined>
}) {
  const { isAgentMode } = useAgentMode()
  if (!isAgentMode.value) usePageStructuredData()
  const route = useRoute()
  const config = useRuntimeConfig()
  const { locale, currentLanguage } = useI18n()
  const title = () => toValue(options.title)
  const description = () => toValue(options.description)
  const image = new URL('/og-share.png', config.public.siteUrl).href

  useSeoMeta({
    title,
    description,
    robots: () => isAgentMode.value ? 'noindex, nofollow' : (options.robots ? toValue(options.robots) : undefined) ?? 'index, follow',
    ogTitle: title,
    ogDescription: description,
    ogType: 'website',
    ogSiteName: 'Webify.tools',
    ogUrl: () => pageCanonicalUrl(config.public.siteUrl, locale.value, route.path, Boolean(route.meta.localeRoute)),
    ogLocale: () => currentLanguage.value.ogLocale,
    ogLocaleAlternate: () => route.meta.localeRoute && isIndexablePublicPath(route.path)
      ? supportedLocales.filter(item => item.code !== locale.value).map(item => item.ogLocale)
      : undefined,
    ogImage: image,
    ogImageType: 'image/png',
    ogImageWidth: 512,
    ogImageHeight: 512,
    ogImageAlt: 'Webify.tools',
    twitterCard: 'summary',
    twitterTitle: title,
    twitterDescription: description,
    twitterImage: image,
    twitterImageAlt: 'Webify.tools',
  })
  useHead({ titleTemplate: '%s' })
}

/** Self canonicals for all pages; hreflang only for indexable public routes. */
export function useLocaleHead() {
  const route = useRoute()
  const config = useRuntimeConfig()
  const { locale, htmlLang } = useI18n()
  useHead(() => {
    const path = stripLocalePath(route.path)
    const siteUrl = config.public.siteUrl
    return {
      htmlAttrs: { lang: htmlLang.value },
      link: [
        { rel: 'canonical' as const, href: pageCanonicalUrl(siteUrl, locale.value, route.path, Boolean(route.meta.localeRoute)) },
        ...(route.meta.localeRoute && isIndexablePublicPath(path) ? localeAlternates(siteUrl, path) : []).map(alternate => ({
          rel: 'alternate' as const,
          hreflang: alternate.hreflang,
          href: alternate.href,
        })),
      ],
    }
  })
}
