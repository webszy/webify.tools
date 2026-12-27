import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import type { VideoMetadata } from '~/processing/video-frame-extractor/types'

// Only the page's fixed sampling parameters enter these snapshots. The
// processors retain ownership of work, cancellation and stale-result guards.
export function useVideoSamplingContract(
  metadata: Readonly<Ref<VideoMetadata | null>>,
  parameters: Readonly<Ref<Record<string, string | number | boolean | undefined>>>,
  state: Readonly<Ref<AgentToolState>>,
  error: Readonly<Ref<AgentErrorCode | undefined>>,
  reset: () => void,
) {
  const { mode } = useAgentMode()
  const mounted = ref(false)
  onMounted(() => { mounted.value = true })
  useAgentDocument(reset)
  const revision = ref(0)
  const execution = shallowRef<{ id: number, revision: number, applied: Record<string, unknown> }>()
  function snapshot(prefix: 'effective' | 'applied') {
    return Object.fromEntries(Object.entries(parameters.value).map(([name, value]) => [`data-agent-${prefix}-${name}`, value]))
  }

  function start() {
    execution.value = { id: (execution.value?.id ?? 0) + 1, revision: revision.value, applied: snapshot('applied') }
  }

  const resultIdentity = computed(() => {
    const task = execution.value
    if (state.value !== 'completed' || task?.revision !== revision.value) return
    return {
      'data-agent-input-revision': task.revision,
      'data-agent-execution-id': task.id,
      ...task.applied,
    }
  })
  const samplingBinding = computed(() => ({
    'data-agent-version': agentContractVersion,
    'data-agent-mode': mode.value,
    'data-agent-state': mounted.value ? state.value : 'mounting',
    'data-agent-error': error.value,
    'data-agent-input-revision': revision.value,
    'data-agent-execution-id': execution.value?.id ?? 0,
    'data-agent-execution-revision': execution.value?.revision,
    'data-agent-input-width': metadata.value?.videoWidth,
    'data-agent-input-height': metadata.value?.videoHeight,
    'data-agent-duration-seconds': metadata.value?.duration,
    ...(metadata.value && snapshot('effective')),
    ...(execution.value?.revision === revision.value && execution.value.applied),
  }))
  return { revision, start, resultIdentity, samplingBinding }
}
