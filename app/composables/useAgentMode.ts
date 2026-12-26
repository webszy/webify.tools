import { resolveAgentMode } from '~/agent/mode'

/** Snapshot the document URL, available even before the client router is ready.
 * Mode transitions always create a new document (see agent-mode.global.ts).
 */
export function useAgentMode() {
  const initial = resolveAgentMode(useRequestURL())
  return {
    mode: computed(() => initial),
    isAgentMode: computed(() => initial === 'agent'),
  }
}

// A document entering BFCache may retain a workspace without unmounting.
export function useAgentDocument(onLeave: () => void) {
  if (!useAgentMode().isAgentMode.value) return
  function restore(event: PageTransitionEvent) {
    if (event.persisted) window.location.reload()
  }
  onMounted(() => {
    window.addEventListener('pagehide', onLeave)
    window.addEventListener('pageshow', restore)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('pagehide', onLeave)
    window.removeEventListener('pageshow', restore)
  })
}
