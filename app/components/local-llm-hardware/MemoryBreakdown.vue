<script setup lang="ts">
import { fill } from '~/i18n/translate'
import { cacheFormatSource, type MemoryEstimate, type ModelPreset } from '~/processing/local-llm-hardware/engine'

const props = defineProps<{ estimate: MemoryEstimate, model?: ModelPreset }>()
const { copy, formatMemory, formatRemaining, formatNumber } = useLocalLlmMemoryFormat()
const metrics = computed(() => ({
  weight: formatMemory(props.estimate.weight?.giB ?? null),
  cacheMemory: formatMemory(props.estimate.kvCacheGiB),
  overheadMemory: formatMemory(props.estimate.overheadGiB),
  total: formatMemory(props.estimate.totalGiB),
  available: formatMemory(props.estimate.availableGiB),
  remaining: formatRemaining(props.estimate.remainingGiB),
}))
const weightSource = computed(() => {
  const weight = props.estimate.weight
  if (!weight) return undefined
  if (weight.source === 'override') return copy.value.overrideSource
  if (weight.source === 'gguf') return copy.value.ggufSource
  return fill(copy.value.bpwSource, { bpw: formatNumber(weight.bpw ?? 0) })
})
</script>

<template>
  <dl class="llm-metrics">
    <div v-for="(value, key) in metrics" :key="key">
      <dt>{{ copy[key] }}</dt>
      <dd :data-memory="key">{{ value }}</dd>
    </div>
  </dl>
  <ul v-if="estimate.issues.length" class="llm-issues">
    <li v-for="issue in estimate.issues" :key="issue">{{ copy.errors[issue] }}</li>
  </ul>
  <ul class="llm-sources">
    <li v-if="weightSource">
      <a v-if="estimate.weight?.sourceUrl" :href="estimate.weight.sourceUrl" target="_blank" rel="noopener noreferrer">{{ weightSource }}</a>
      <span v-else>{{ weightSource }}</span>
    </li>
    <li v-if="model"><a :href="model.sourceUrl" target="_blank" rel="noopener noreferrer">{{ copy.modelSource }}</a></li>
    <li v-if="model"><a :href="model.architectureUrl" target="_blank" rel="noopener noreferrer">{{ copy.architectureSource }}</a></li>
    <li v-if="estimate.kvCacheGiB !== null"><a :href="cacheFormatSource" target="_blank" rel="noopener noreferrer">{{ copy.cacheSource }}</a></li>
  </ul>
</template>

<style scoped>
.llm-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(126px, 100%), 1fr)); gap: 10px 16px; margin: 0; }
.llm-metrics > div { min-width: 0; }
.llm-metrics dt { color: var(--color-secondary); font-size: 12px; line-height: 1.4; }
.llm-metrics dd { margin: 3px 0 0; color: var(--color-on-surface); font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.llm-issues { margin-top: 12px; padding-inline-start: 17px; list-style: disc; color: var(--color-error); font-size: 13px; }
.llm-sources { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 12px; color: var(--color-secondary); font-size: 12px; }
.llm-sources a { text-decoration: underline; text-underline-offset: 2px; overflow-wrap: anywhere; }
.llm-sources a:hover { color: var(--color-primary); }
</style>
