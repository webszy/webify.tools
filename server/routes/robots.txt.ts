export default defineEventHandler((event) => {
  const siteUrl = useRuntimeConfig(event).public.siteUrl
  const sitemapUrl = new URL('/sitemap.xml', siteUrl).href

  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'public, max-age=300')
  return `User-agent: *\nAllow: /\n\nSitemap: ${sitemapUrl}\n`
})
