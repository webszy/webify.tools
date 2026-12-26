<script setup lang="ts">
import { useOfflineAvailability } from '~/composables/useOfflineAvailability'
import { prepareRedactionOffline } from '~/processing/redaction/offline'
const { t } = useI18n()
const { buildId, ready, refresh, invalidate } = useOfflineAvailability('sensitive-redactor')
const state = ref<'idle' | 'working' | 'ready' | 'error'>('idle')
watch(ready, (available) => {
  if (available) state.value = 'ready'
  else if (state.value === 'ready') state.value = 'error'
})
function workerFailed() {
  invalidate()
  state.value = 'error'
}
onMounted(() => {
  window.addEventListener('redaction-worker-error', workerFailed)
  if (!navigator.onLine) void refresh().then(() => { if (!ready.value) state.value = 'error' })
})
onBeforeUnmount(() => window.removeEventListener('redaction-worker-error', workerFailed))
async function prepare() {
  if (state.value === 'working') return
  state.value = 'working'
  if (await prepareRedactionOffline(buildId)) await refresh()
  state.value = ready.value ? 'ready' : 'error'
}
</script>

<template>
  <div class="offline-preparation">
    <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="state === 'working' || state === 'ready'" @click="prepare"><UIcon name="i-lucide-download-cloud" aria-hidden="true" />{{ state === 'working' ? t('pages.redaction.offlinePreparing') : t('pages.redaction.offline') }}</button>
    <p v-if="state === 'ready' || state === 'error'" role="status">{{ state === 'ready' ? t('pages.redaction.offlineReady') : t('pages.redaction.offlineFailed') }}</p>
  </div>
</template>

<style scoped>
.offline-preparation { margin-top: 18px; }
.offline-preparation p { margin-top: 6px; font-size: 12px; }
</style>
