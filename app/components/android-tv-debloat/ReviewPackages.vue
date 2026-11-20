<script setup lang="ts">
import { fill } from '~/i18n/translate'
import { packageRisks, type PackageRisk, type ReviewedPackage } from '~/processing/android-tv-debloat/package-catalog'
import type { ParsedPackageList } from '~/processing/android-tv-debloat/package-list'

const props = defineProps<{ analysis: ParsedPackageList }>()
const selection = defineModel<string[]>({ required: true })
const emit = defineEmits<{ export: [] }>()
const { messages, htmlLang, t } = useI18n()
const copy = computed(() => messages.value.tools['android-tv-debloat'].ui)
const search = ref('')
const risk = ref<PackageRisk | 'all'>('all')
const page = ref(1)
const pageSize = 24
const group = useId()
const list = useTemplateRef<HTMLElement>('list')
const selected = computed(() => new Set(selection.value))
const formatter = computed(() => new Intl.NumberFormat(htmlLang.value))
const counts = computed(() => {
  const total = props.analysis.packages.length
  const unknown = props.analysis.packages.filter(entry => entry.risk === 'unknown').length
  return { total, known: total - unknown, unknown, selected: selection.value.length }
})
const riskOptions = computed(() => [
  { value: 'all' as const, label: copy.value.review.all },
  ...packageRisks.map(value => ({ value, label: copy.value.risks[value] })),
])
const matching = computed(() => {
  const query = search.value.trim().toLowerCase()
  return props.analysis.packages.filter(entry => (risk.value === 'all' || entry.risk === risk.value)
    && entry.name.toLowerCase().includes(query))
})
const pages = computed(() => Math.max(1, Math.ceil(matching.value.length / pageSize)))
const visible = computed(() => matching.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const colors = { low: 'success', caution: 'warning', high: 'error', critical: 'error', unknown: 'neutral' } as const

function toggle(entry: ReviewedPackage) {
  if (entry.risk === 'critical') return
  const next = new Set(selection.value)
  if (next.has(entry.name)) next.delete(entry.name)
  else next.add(entry.name)
  selection.value = [...next]
}

function clearFilters() {
  search.value = ''
  risk.value = 'all'
}

async function changePage(value: number) {
  if (value < 1 || value > pages.value) return
  page.value = value
  await nextTick()
  list.value?.focus()
}

watch([search, risk], () => { page.value = 1 }, { flush: 'sync' })
</script>

<template>
  <dl class="tv-counts">
    <div v-for="(count, key) in counts" :key="key">
      <dt>{{ copy.review[key] }}</dt>
      <dd :aria-live="key === 'selected' ? 'polite' : undefined" :data-tv-count="key">{{ formatter.format(count) }}</dd>
    </div>
  </dl>
  <p>{{ copy.review.catalog }} {{ copy.review.protected }}</p>
  <div class="tv-filters">
    <UFormField :label="copy.review.search" class="min-w-0">
      <UInput
        v-model="search"
        class="w-full"
        icon="i-lucide-search"
        type="search"
        autocapitalize="off"
        autocomplete="off"
        :spellcheck="false"
      />
    </UFormField>
    <UFormField :label="copy.review.filter" class="min-w-0">
      <USelect
        v-model="risk"
        :items="riskOptions"
        class="w-full"
        :ui="{ value: 'whitespace-normal wrap-anywhere text-start', itemLabel: 'whitespace-normal', content: 'max-w-[calc(100vw-2rem)]' }"
      />
    </UFormField>
  </div>
  <div class="tv-actions">
    <UButton
      type="button"
      class="tv-primary"
      trailing-icon="i-lucide-arrow-right"
      :disabled="!selection.length"
      :label="copy.review.continue"
      @click="emit('export')"
    />
    <UButton type="button" color="neutral" variant="outline" :disabled="!selection.length" :label="copy.review.clear" @click="selection = []" />
  </div>

  <ul v-if="visible.length" ref="list" class="tv-packages" tabindex="-1">
    <li v-for="(entry, index) in visible" :key="entry.name" :data-tv-package="entry.name">
      <label class="tv-package" :class="{ 'is-selected': selected.has(entry.name) }">
        <input
          type="checkbox"
          :checked="selected.has(entry.name)"
          :disabled="entry.risk === 'critical'"
          :aria-labelledby="`${group}-name-${index}`"
          :aria-describedby="`${group}-risk-${index} ${group}-role-${index}`"
          @change="toggle(entry)"
        >
        <span :id="`${group}-name-${index}`" class="tv-package-name"><code>{{ entry.name }}</code></span>
        <UBadge
          :id="`${group}-risk-${index}`"
          :color="colors[entry.risk]"
          variant="subtle"
          :icon="entry.risk === 'critical' ? 'i-lucide-lock-keyhole' : undefined"
          :label="copy.risks[entry.risk]"
          class="tv-risk max-w-full whitespace-normal"
          :data-tv-risk="entry.risk"
        />
        <span :id="`${group}-role-${index}`" class="tv-package-role">{{ copy.roles[entry.role ?? 'unknown'] }}</span>
      </label>
    </li>
  </ul>
  <div v-else class="tv-filters-empty">
    <p role="status">{{ copy.review.empty }}</p>
    <UButton type="button" variant="link" color="primary" :label="t('common.clearFilters')" @click="clearFilters" />
  </div>
  <div v-if="pages > 1" class="tv-actions justify-between">
    <UButton type="button" variant="outline" color="neutral" :disabled="page === 1" :label="copy.previous" @click="changePage(page - 1)" />
    <span role="status">{{ fill(copy.review.pagination, { page: formatter.format(page), pages: formatter.format(pages) }) }}</span>
    <UButton type="button" variant="outline" color="neutral" :disabled="page === pages" :label="copy.next" @click="changePage(page + 1)" />
  </div>
</template>

<style scoped>
.tv-counts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.tv-counts > div {
  display: grid;
  gap: 6px;
  padding: 12px;
  border-radius: 12px;
  background: var(--color-surface-container-low);
}
.tv-counts dt { color: var(--color-secondary); font-size: .8125rem; }
.tv-counts dd { font-size: 1.25rem; font-weight: 650; font-variant-numeric: tabular-nums; }
.tv-filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 15rem); gap: 12px; }
.tv-packages { border: 1px solid var(--color-outline-variant); border-radius: 12px; }
.tv-packages > li + li { border-top: 1px solid var(--color-outline-variant); }
.tv-packages > li:first-child > label { border-start-start-radius: 11px; border-start-end-radius: 11px; }
.tv-packages > li:last-child > label { border-end-start-radius: 11px; border-end-end-radius: 11px; }
.tv-package {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: start;
  gap: 5px 10px;
  min-height: 44px;
  padding: 12px;
}
.tv-package:has(input:not(:disabled)) { cursor: pointer; }
.tv-package.is-selected { background: var(--color-primary-fixed); }
.tv-package input { margin-block-start: 3px; }
.tv-package-name { min-width: 0; font-weight: 550; }
.tv-package-role { grid-column: 2 / -1; min-width: 0; color: var(--color-secondary); font-size: .8125rem; }
.tv-risk { justify-self: start; }
.tv-filters-empty { display: grid; justify-items: start; }
@media (max-width: 639px) {
  .tv-counts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tv-filters { grid-template-columns: minmax(0, 1fr); }
  .tv-package { grid-template-columns: auto minmax(0, 1fr); }
  .tv-risk { grid-column: 2; }
}
</style>
