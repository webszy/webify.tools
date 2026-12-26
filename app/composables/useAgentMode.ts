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
