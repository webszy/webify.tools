export default defineNuxtPlugin((nuxtApp) => {
  if (useAgentMode().isAgentMode.value) return
  const { restoreRecentTools, rememberTool } = useRecentTools()
  // Restore browser state after SSR hydration so the initial Dock matches the server.
  onNuxtReady(() => {
    restoreRecentTools()
    rememberTool(nuxtApp.$router.currentRoute.value.path)
    const stopTracking = nuxtApp.$router.afterEach((to, _from, failure) => {
      if (!failure) rememberTool(to.path)
    })
    nuxtApp.vueApp.onUnmount(stopTracking)
  })
})
