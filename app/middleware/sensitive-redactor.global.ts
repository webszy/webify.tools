export default defineNuxtRouteMiddleware((to, from) => {
  const sensitive = (path: string) => /\/privacy-tools\/sensitive-(?:text|file)-redactor\/?$/i.test(path)
  // A fresh document discards third-party scripts/listeners loaded on another
  // tool. Navigation between these two private editors remains client-side.
  if (import.meta.client && from.matched.length && sensitive(to.path) && !sensitive(from.path)) {
    return navigateTo(to.fullPath, { external: true, replace: true })
  }
})
