<script setup lang="ts">
import { REDACTION_LIMITS } from '~/processing/redaction/validation'
defineProps<{ kind: 'text' | 'file' }>()
const { t, htmlLang } = useI18n()
const values = computed(() => {
  const limits = { ...REDACTION_LIMITS, fileMiB: REDACTION_LIMITS.fileBytes / 1024 ** 2, zipTotalMiB: REDACTION_LIMITS.zipTotalBytes / 1024 ** 2, zipEntryMiB: REDACTION_LIMITS.zipEntryBytes / 1024 ** 2, seconds: REDACTION_LIMITS.taskMilliseconds / 1000 }
  return Object.fromEntries(Object.entries(limits).map(([key, value]) => [key, value.toLocaleString(htmlLang.value)]))
})
</script>

<template>
  <details class="redaction-limits">
    <summary>{{ t('pages.redaction.limitsTitle') }}</summary>
    <p>{{ t('pages.redaction.textLimitsDetails', values) }}</p>
    <p v-if="kind === 'file'">{{ t('pages.redaction.fileLimitsDetails', values) }}</p>
  </details>
</template>

<style scoped>
.redaction-limits { color: var(--color-secondary); font-size: 12px; line-height: 1.75; overflow-wrap: anywhere; }
summary { width: fit-content; min-height: 44px; padding-block: 10px; cursor: pointer; }
summary:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; border-radius: 4px; }
p { margin-top: 6px; }
</style>
