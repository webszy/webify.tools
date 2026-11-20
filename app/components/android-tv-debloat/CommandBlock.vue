<script setup lang="ts">
import CopyTextButton from './CopyTextButton.vue'
import { fill } from '~/i18n/translate'

defineProps<{ label: string, command: string }>()
const { messages } = useI18n()
const copy = computed(() => messages.value.tools['android-tv-debloat'].ui)
</script>

<template>
  <div class="tv-command">
    <div class="flex flex-wrap items-center justify-between gap-x-3">
      <span class="font-medium">{{ label }}</span>
      <CopyTextButton :text="command" :label="copy.copy" :aria-label="fill(copy.copyCommand, { label })" />
    </div>
    <pre :aria-label="label"><code data-tv-command>{{ command }}</code></pre>
  </div>
</template>

<style scoped>
.tv-command {
  display: grid;
  gap: 8px;
  min-width: 0;
  padding: 8px 12px 12px;
  border: 1px solid var(--color-outline-variant);
  border-radius: 12px;
  background: var(--color-surface-container-low);
}

pre {
  margin: 0;
  font-size: .8125rem;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
