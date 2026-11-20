<script setup lang="ts">
import type { ToolId } from '~/data/tools'
import { tools } from '~/data/tools'

const factKeys = ['input', 'output', 'how', 'privacy', 'limitations'] as const
type FactKey = typeof factKeys[number]

const props = defineProps<{ id: ToolId, omit?: readonly FactKey[] }>()
const { t, messages } = useI18n()
const registryTool = computed(() => tools.find(tool => tool.id === props.id))
const copy = computed(() => messages.value.tools[props.id])
const facts = computed(() => 'facts' in copy.value ? copy.value.facts : undefined)
const visibleFacts = computed(() => {
  const data = facts.value
  if (!data) return []
  const privacy = 'privacy' in data ? data.privacy : undefined
  return factKeys.filter(key => !props.omit?.includes(key) && (key !== 'privacy' || registryTool.value?.localOnly)).map(key => ({
    key,
    label: t(key === 'privacy' && privacy ? 'nav.privacy' : `toolFacts.${key}`),
    value: key === 'privacy' ? privacy ?? t('toolFacts.localProcessing') : data[key],
  }))
})
const headingId = useId()
</script>

<template>
  <section v-if="registryTool?.status === 'ready' && visibleFacts.length" class="tool-facts" :data-tool-facts="id" :aria-labelledby="headingId">
    <h2 :id="headingId">{{ t('toolFacts.title', { name: copy.name }) }}</h2>
    <dl>
      <div v-for="fact in visibleFacts" :key="fact.key">
        <dt>{{ fact.label }}</dt>
        <dd :data-tool-fact="fact.key">{{ fact.value }}</dd>
      </div>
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
