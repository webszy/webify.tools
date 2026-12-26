import { resolveAgentMode } from '~/agent/mode'

export default defineNuxtRouteMiddleware((to, from) => {
  if (import.meta.server || !from.matched.length) return
  const target = new URL(to.fullPath, location.origin)
  const current = new URL(from.fullPath, location.origin)
  if (resolveAgentMode(current) === 'normal' && resolveAgentMode(target) === 'normal') return
  if (target.origin !== location.origin) return abortNavigation()
  if (current.pathname === target.pathname && current.search === target.search) return
  // Neither inherited analytics scripts nor a prior file session can cross this boundary.
  return navigateTo(target.href, { external: true })
})
