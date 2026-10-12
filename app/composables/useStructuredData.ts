import { breadcrumbStructuredData, pageStructuredData, serializeStructuredData, type BreadcrumbItem } from '~/utils/structured-data'
import { pageCanonicalUrl } from '~/utils/locale-seo'

export function usePageStructuredData() {
  const route = useRoute()
  const config = useRuntimeConfig()
  const { locale, messages } = useI18n()
  useHead(() => {
    const data = pageStructuredData({
      siteUrl: config.public.siteUrl, path: route.path, locale: locale.value,
      localeRoute: Boolean(route.meta.localeRoute), messages: messages.value,
    })
    return { script: data ? [{ key: 'page-jsonld', type: 'application/ld+json', textContent: serializeStructuredData(data) }] : [] }
  })
}

export function useBreadcrumbStructuredData(items: MaybeRefOrGetter<readonly BreadcrumbItem[]>) {
  const route = useRoute()
  const config = useRuntimeConfig()
  const { locale } = useI18n()
  useHead(() => {
    const url = pageCanonicalUrl(config.public.siteUrl, locale.value, route.path, Boolean(route.meta.localeRoute))
    const data = breadcrumbStructuredData(config.public.siteUrl, url, toValue(items))
    return { script: data ? [{ key: 'breadcrumb-jsonld', type: 'application/ld+json', textContent: serializeStructuredData(data) }] : [] }
  })
}
