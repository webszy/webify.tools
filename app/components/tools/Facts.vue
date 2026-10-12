<script setup lang="ts">
import type { ToolId } from '~/data/tools'
import { tools } from '~/data/tools'

const props = defineProps<{ id: ToolId }>()
const { t, messages } = useI18n()
const registryTool = computed(() => tools.find(tool => tool.id === props.id))
const copy = computed(() => messages.value.tools[props.id])
const facts = computed(() => 'facts' in copy.value ? copy.value.facts : undefined)
const headingId = useId()
</script>

<template>
  <section v-if="registryTool?.status === 'ready' && facts" class="tool-facts" :aria-labelledby="headingId">
    <h2 :id="headingId">{{ t('toolFacts.title', { name: copy.name }) }}</h2>
    <dl>
      <div><dt>{{ t('toolFacts.input') }}</dt><dd>{{ facts.input }}</dd></div>
      <div><dt>{{ t('toolFacts.output') }}</dt><dd>{{ facts.output }}</dd></div>
      <div><dt>{{ t('toolFacts.how') }}</dt><dd>{{ facts.how }}</dd></div>
      <div v-if="registryTool.localOnly"><dt>{{ t('toolFacts.privacy') }}</dt><dd>{{ t('toolFacts.localProcessing') }}</dd></div>
      <div><dt>{{ t('toolFacts.limitations') }}</dt><dd>{{ facts.limitations }}</dd></div>
    </dl>
  </section>
</template>

<style scoped>
.tool-facts { width: 100%; max-width: 960px; margin: 32px auto 0; padding-top: 24px; border-top: 1px solid var(--color-outline-variant); color: var(--color-secondary); overflow-wrap: anywhere; }
.tool-facts h2 { margin: 0 0 16px; color: var(--color-on-surface); font-size: 18px; font-weight: 600; line-height: 1.4; }
.tool-facts dl { margin: 0; display: grid; gap: 12px; }
.tool-facts dl > div { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 8px 16px; }
.tool-facts dt { color: var(--color-on-surface); font-weight: 500; }
.tool-facts dt, .tool-facts dd { margin: 0; font-size: 13px; line-height: 1.6; }
@media (max-width: 639px) { .tool-facts dl > div { grid-template-columns: minmax(0, 1fr); gap: 2px; } }
</style>
