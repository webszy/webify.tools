<script setup lang="ts">
import { prepareRedactionOffline } from '~/processing/redaction/offline'
const { t } = useI18n()
const config = useRuntimeConfig()
const state = ref<'idle' | 'working' | 'ready' | 'error'>('idle')
async function prepare() {
  if (state.value === 'working') return
  state.value = 'working'
  state.value = await prepareRedactionOffline(config.app.buildId) ? 'ready' : 'error'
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
