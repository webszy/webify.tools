import { offlineAvailable } from '~/processing/offline-controller'

export function useOfflineAvailability(tool: Parameters<typeof offlineAvailable>[0]) {
  const { buildId } = useRuntimeConfig().app
  const route = useRoute()
  const ready = ref(false)
  let revision = 0

  async function refresh() {
    const id = ++revision
    const available = await offlineAvailable(tool, buildId)
    if (revision === id) ready.value = available
  }
  function invalidate() {
    revision++
    ready.value = false
  }
  watch(() => route.path, () => { invalidate(); void refresh() })
  onMounted(() => {
    void refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('offline', refresh)
    window.addEventListener('online', refresh)
    navigator.serviceWorker?.addEventListener('controllerchange', refresh)
  })
  onBeforeUnmount(() => {
    invalidate()
    window.removeEventListener('focus', refresh)
    window.removeEventListener('offline', refresh)
    window.removeEventListener('online', refresh)
    navigator.serviceWorker?.removeEventListener('controllerchange', refresh)
  })
  return { buildId, ready, refresh, invalidate }
}
