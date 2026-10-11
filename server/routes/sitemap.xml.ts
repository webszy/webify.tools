import { supportedLocales } from '~~/app/config/locales'
import { toolCategories } from '~~/app/data/tool-categories'
import { tools } from '~~/app/data/tools'
import { getSitemapPaths, renderLocalizedSitemapXml } from '../utils/sitemap'

export default defineEventHandler((event) => {
  const siteUrl = useRuntimeConfig(event).public.siteUrl
  const paths = getSitemapPaths(toolCategories, tools, supportedLocales.map(locale => locale.code))

  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'public, max-age=300')
  return renderLocalizedSitemapXml(siteUrl, paths, supportedLocales)
})
