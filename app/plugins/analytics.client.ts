type AnalyticsWindow = Window & { dataLayer?: unknown[][], gtag?: (...args: unknown[]) => void }
export default defineNuxtPlugin((nuxtApp) => {
  const measurementId = useRuntimeConfig().public.gaMeasurementId.trim()
  if (!/^G-[A-Z0-9]+$/i.test(measurementId)) return
  const target = window as AnalyticsWindow
  target.dataLayer ??= []
  target.gtag = (...args) => { target.dataLayer!.push(args) }
  target.gtag('js', new Date())
  target.gtag('config', measurementId, { send_page_view: false })
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
  document.head.append(script)
  let lastPath = ''
  nuxtApp.hook('page:finish', () => {
    const path = window.location.pathname
    if (path === lastPath) return
    lastPath = path
    // Do not send checkout IDs, auth hashes or other query parameters to analytics.
    target.gtag?.('event', 'page_view', { page_location: `${window.location.origin}${path}`, page_path: path, page_title: document.title })
  })
})
