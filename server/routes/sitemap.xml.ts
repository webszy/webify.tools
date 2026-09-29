import { toolCategories } from '~~/app/data/tool-categories'
import { tools } from '~~/app/data/tools'
import { getSitemapPaths, renderSitemapXml } from '../utils/sitemap'

export default defineEventHandler((event) => {
  const siteUrl = useRuntimeConfig(event).public.siteUrl
  const paths = getSitemapPaths(toolCategories, tools)

  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'public, max-age=300')
  return renderSitemapXml(siteUrl, paths)
})
