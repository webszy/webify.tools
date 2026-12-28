<script setup lang="ts">
import { estimateAttributes } from '~/agent/tools/llm-results'
import { fitBadge, type LocalLlmResultRow } from '~/composables/useLocalLlmMemoryFormat'
import type { ModelPreset, WeightQuantization } from '~/processing/local-llm-hardware/engine'

const props = defineProps<{
  rows: readonly LocalLlmResultRow[]
  labelledBy: string
  catalog?: boolean
  selected?: WeightQuantization
}>()
const emit = defineEmits<{ view: [model: ModelPreset, quantization: WeightQuantization] }>()
const { copy, columns, rowValues } = useLocalLlmMemoryFormat()
const visibleColumns = computed(() => props.catalog ? columns : columns.filter(column => column !== 'model' && column !== 'parameters'))
const displayed = computed(() => props.rows.map(row => ({ row, values: rowValues(row) })))
const expanded = ref<string>()
const tableId = useId()

function toggle(id: string) {
  expanded.value = expanded.value === id ? undefined : id
}

async function reveal(id: string) {
  expanded.value = id
  await nextTick()
  const trigger = document.getElementById(`${tableId}-${id}`)
  trigger?.focus({ preventScroll: true })
  trigger?.scrollIntoView({ block: 'center' })
}

function view(row: LocalLlmResultRow) {
  if (row.model) emit('view', row.model, row.quantization)
}

defineExpose({ reveal })
</script>

<template>
  <div class="llm-table-wrap">
    <table role="table" :aria-labelledby="labelledBy" class="llm-table" :class="{ 'llm-catalog-table': catalog }">
      <thead role="rowgroup">
        <tr role="row">
          <th v-for="column in visibleColumns" :key="column" :class="`llm-col-${column}`" scope="col" role="columnheader">{{ copy[column] }}</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <template v-for="{ row, values } in displayed" :key="row.id">
          <tr
            role="row" :data-model-row="row.id" :data-fit="row.estimate.status" :data-selected="row.quantization === selected || undefined"
            :data-agent-member="catalog ? row.id : undefined"
            v-bind="catalog && row.model ? estimateAttributes(row.estimate, row.model.id, row.quantization, row.model.parameterCount) : {}"
          >
            <td v-for="column in visibleColumns" :key="column" role="cell" :data-column="column">
              <span class="llm-cell-label" aria-hidden="true">{{ copy[column] }}</span>
              <button
                v-if="column === 'model'" :id="`${tableId}-${row.id}`" type="button" class="llm-row-name"
                :aria-expanded="expanded === row.id" :aria-controls="expanded === row.id ? `${tableId}-${row.id}-details` : undefined"
                @click="toggle(row.id)"
              >
                <UIcon :name="expanded === row.id ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" aria-hidden="true" />
                <span>{{ values.model }}</span>
              </button>
              <UBadge v-else-if="column === 'statusColumn'" v-bind="fitBadge(row.estimate.status)">
                {{ values[column] }}
              </UBadge>
              <span v-else>{{ values[column] }}</span>
            </td>
          </tr>
          <tr v-if="catalog && expanded === row.id" :id="`${tableId}-${row.id}-details`" role="row" class="llm-details-row">
            <td :colspan="visibleColumns.length" role="cell">
              <h3>{{ copy.details }}</h3>
              <LocalLlmHardwareMemoryBreakdown :estimate="row.estimate" :model="row.model" />
              <UButton color="primary" variant="soft" trailing-icon="i-lucide-arrow-right" @click="view(row)">{{ copy.view }}</UButton>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.llm-table-wrap { min-width: 0; container-type: inline-size; }
.llm-table { width: 100%; border-collapse: collapse; table-layout: fixed; color: var(--color-on-surface); font-size: 12px; line-height: 1.4; font-variant-numeric: tabular-nums; }
.llm-table th, .llm-table td { padding: 9px 6px; border-bottom: 1px solid var(--color-outline-variant); text-align: start; vertical-align: middle; overflow-wrap: anywhere; }
.llm-table th { color: var(--color-secondary); font-size: 11px; font-weight: 600; }
.llm-col-model { width: 23%; }
.llm-col-statusColumn { width: 17%; }
.llm-col-quantization { width: 13%; }
.llm-table tr[data-selected] { background: var(--color-surface-container-low); }
.llm-table td[data-column="total"] { font-weight: 650; }
.llm-table td[data-column="quantization"] { font-family: var(--font-mono); font-size: 11px; }
.llm-row-name { display: flex; align-items: center; gap: 4px; min-height: 32px; padding: 0; color: var(--color-on-surface); font-weight: 650; text-align: start; cursor: pointer; }
.llm-row-name:hover { color: var(--color-primary); }
.llm-row-name .iconify { flex: none; width: 14px; height: 14px; color: var(--color-secondary); }
.llm-table .llm-details-row > td { padding: 14px 12px; background: var(--color-surface-container-low); }
.llm-details-row h3 { margin: 0 0 9px; font-size: 13px; font-weight: 650; }
.llm-details-row :deep(button[data-slot="base"]) { margin-top: 12px; white-space: normal; text-align: start; }
.llm-cell-label { display: none; }

@container (max-width: 41rem) {
  .llm-catalog-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .llm-catalog-table, .llm-catalog-table tbody { display: block; }
  .llm-catalog-table tr[data-model-row] { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; margin-block: 9px; padding: 10px 12px; border: 1px solid var(--color-outline-variant); border-radius: 12px; }
  .llm-catalog-table td, .llm-catalog-table .llm-details-row td { display: block; padding: 0; border: 0; }
  .llm-catalog-table td[data-column="model"] { grid-column: 1 / -1; }
  .llm-catalog-table .llm-row-name { min-height: 44px; width: 100%; }
  .llm-catalog-table .llm-cell-label { display: block; margin-bottom: 2px; color: var(--color-secondary); font-family: var(--font-sans); font-size: 11px; font-weight: 500; }
  .llm-catalog-table td[data-column="model"] .llm-cell-label { display: none; }
  .llm-catalog-table .llm-details-row { display: block; margin-top: -5px; border-radius: 12px; }
  .llm-catalog-table .llm-details-row td { border-radius: inherit; padding: 12px; }
}
@container (max-width: 28rem) {
  .llm-table:not(.llm-catalog-table) th, .llm-table:not(.llm-catalog-table) td { padding-inline: 3px; font-size: 10px; }
  .llm-table:not(.llm-catalog-table) :deep(span[data-slot="base"]) { font-size: 10px; padding-inline: 4px; }
  .llm-table:not(.llm-catalog-table) .llm-col-statusColumn { width: 20%; }
}
@container (max-width: 22rem) {
  .llm-table:not(.llm-catalog-table) thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .llm-table:not(.llm-catalog-table), .llm-table:not(.llm-catalog-table) tbody { display: block; }
  .llm-table:not(.llm-catalog-table) tr[data-model-row] { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; margin-bottom: 8px; padding: 10px; border: 1px solid var(--color-outline-variant); border-radius: 10px; }
  .llm-table:not(.llm-catalog-table) td { display: block; padding: 0; border: 0; font-size: 12px; }
  .llm-table:not(.llm-catalog-table) .llm-cell-label { display: block; margin-bottom: 2px; color: var(--color-secondary); font-family: var(--font-sans); font-size: 11px; font-weight: 500; }
}
</style>
