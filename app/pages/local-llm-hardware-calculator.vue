<script setup lang="ts">
import { agentContractVersion, type AgentToolState } from '~/agent/contract'
import { estimateAttributes } from '~/agent/tools/llm-results'
import ToolStory from '~/components/tools/ToolStory.vue'
import { readLlmNumber } from '~/composables/useLocalLlmHardwareCalculator'
import { fitBadge } from '~/composables/useLocalLlmMemoryFormat'
import { localLlmModels } from '~/data/local-llm-models'
import { fill } from '~/i18n/translate'
import {
  cachePrecisions, CONTEXT_PRESETS, inRange, limits, weightQuantizations,
  type ModelPreset, type WeightQuantization,
} from '~/processing/local-llm-hardware/engine'
import { pageCanonicalUrl } from '~/utils/locale-seo'
import { serializeStructuredData } from '~/utils/structured-data'

const { mode: pageMode, isAgentMode } = useAgentMode()
const id = 'local-llm-hardware-calculator'
const faqId = `${id}-faq`
const route = useRoute()
const config = useRuntimeConfig()
const category = useCategoryCopy('developer-tools')
const { messages, locale, htmlLang, t, tp } = useI18n()
const tool = computed(() => messages.value.tools[id])
const content = computed(() => tool.value.content)
const { copy, columns, rowValues, formatMemory, formatNumber } = useLocalLlmMemoryFormat()
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
if (!isAgentMode.value) useHead(() => ({
  script: [{
    key: faqId,
    type: 'application/ld+json',
    textContent: serializeStructuredData({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': `${pageCanonicalUrl(config.public.siteUrl, locale.value, route.path, Boolean(route.meta.localeRoute))}#${faqId}`,
      inLanguage: htmlLang.value,
      mainEntity: Object.values(content.value.faq).map(({ question, answer }) => ({
        '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer },
      })),
    }),
  }],
}))

const {
  ready, mode, hardwareType, hardwareInputs, available, validSettings,
  contextPreset, customContext, cacheSetting, keyPrecision, valuePrecision, overheadPercent,
  selectedModel, selectedQuantization, preset, customBillions, customAttention, customArchitecture, ggufOverride,
  comparison, estimate, search, quantizationFilter, fitFilter, sort, results, summaries, openCalculation,
} = useLocalLlmHardwareCalculator()

const tabs = computed(() => [
  { label: copy.value.modelMode, value: 'model' },
  { label: copy.value.hardwareMode, value: 'hardware' },
])
const hardwareOptions = computed(() => [
  { label: copy.value.gpu, value: 'gpu' },
  { label: copy.value.unified, value: 'unified' },
  { label: copy.value.cpu, value: 'cpu' },
])
const hardwareFields = {
  gpu: ['vram', 'systemRam'],
  unified: ['unifiedTotal', 'unifiedReserved'],
  cpu: ['ram'],
} as const
const hardwareNote = computed(() => hardwareType.value === 'gpu' ? copy.value.gpuNote : hardwareType.value === 'unified' ? copy.value.unifiedNote : '')
const presetOptions = computed(() => [
  ...localLlmModels.map(model => ({ label: model.name, value: model.id })),
  { label: copy.value.custom, value: 'custom' },
])
const contextOptions = computed(() => [
  ...CONTEXT_PRESETS.map(tokens => ({ label: `${tokens / 1024}K`, value: String(tokens) })),
  { label: copy.value.custom, value: 'custom' },
])
const cacheOptions = computed(() => [
  { label: 'F16', value: 'f16' },
  { label: copy.value.advanced, value: 'advanced' },
])
const attentionOptions = computed(() => [
  { label: copy.value.unsupported, value: 'unsupported' },
  { label: copy.value.full, value: 'full' },
])
const quantizationOptions = computed(() => [{ label: copy.value.allQuantizations, value: 'all' },
  ...weightQuantizations.map(value => ({ label: value, value })),
])
const fitOptions = computed(() => [
  { label: copy.value.compatible, value: 'compatible' },
  { label: copy.value.allStatuses, value: 'all' },
  ...Object.entries(copy.value.status).map(([value, label]) => ({ value, label })),
])
const sortOptions = computed(() => Object.entries(copy.value.sortLabels).map(([value, label]) => ({ value, label })))
const architectureFields = [
  { key: 'layers', label: 'layers', range: limits.layers },
  { key: 'kvHeads', label: 'kvHeads', range: limits.kvHeads },
  { key: 'keyHeadDimension', label: 'keyDimension', range: limits.headDimension },
  { key: 'valueHeadDimension', label: 'valueDimension', range: limits.headDimension },
] as const
const customParameterRange = { min: limits.parameters.min / 1e9, max: limits.parameters.max / 1e9 }
const selectUi = { itemLabel: 'whitespace-normal wrap-break-word', content: 'max-w-[calc(100vw-2rem)]' }
const percent = computed(() => new Intl.NumberFormat(htmlLang.value, { style: 'percent' }).format(overheadPercent.value / 100))
const bounds = computed(() => new Intl.NumberFormat(htmlLang.value, { maximumFractionDigits: 9 }))

function rangeError(
  raw: string | number,
  range: { min: number, max: number },
  { whole = false, optional = false } = {},
) {
  if (optional && raw === '') return undefined
  const value = readLlmNumber(raw)
  if (inRange(value, range) && (!whole || Number.isSafeInteger(value))) return undefined
  return fill(whole ? copy.value.errors.whole : copy.value.errors.range, {
    min: bounds.value.format(range.min), max: bounds.value.format(range.max),
  })
}

function hardwareError(field: typeof hardwareFields[ keyof typeof hardwareFields ][number]) {
  const error = rangeError(hardwareInputs[field], limits.memory)
  if (error || field !== 'unifiedReserved') return error
  const total = readLlmNumber(hardwareInputs.unifiedTotal)
  const reserve = readLlmNumber(hardwareInputs.unifiedReserved)
  return total !== null && reserve !== null && reserve > total ? copy.value.errors.reserve : undefined
}

// The calculator is synchronous. A revision identifies a configuration, not
// a worker invocation. Do not retain the configuration as a serialized string.
const revision = ref(0)
watch([
  mode, hardwareType, hardwareInputs, contextPreset, customContext, cacheSetting,
  keyPrecision, valuePrecision, overheadPercent, selectedModel, selectedQuantization,
  customBillions, customAttention, customArchitecture, ggufOverride,
  search, quantizationFilter, fitFilter, sort,
], () => { revision.value++ }, { flush: 'sync' })

const validModel = computed(() => {
  if (!estimate.value?.weight) return false
  if (preset.value) return true
  if (customBillions.value !== '') {
    const n = readLlmNumber(customBillions.value)
    if (!inRange(n, customParameterRange) || Math.round(n * 1e9) / 1e9 !== n) return false
  }
  return customAttention.value !== 'full' || architectureFields.every(({ key, range }) => {
    const n = readLlmNumber(customArchitecture[key])
    return inRange(n, range) && Number.isSafeInteger(n)
  })
})
const agentState = computed<AgentToolState>(() => {
  if (!ready.value) return 'mounting'
  if (!validSettings.value || (mode.value === 'model' && !validModel.value)) return 'error'
  return 'completed'
})
const current = computed(() => agentState.value === 'completed')
const resultBinding = computed(() => current.value ? {
  'data-agent-input-revision': revision.value,
  'data-agent-execution-id': revision.value,
  'data-agent-calculation-mode': mode.value,
  'data-agent-outcome': mode.value === 'model' ? 'estimate' : results.value.length ? 'models' : 'empty',
  'data-agent-result-count': mode.value === 'model' ? 1 : results.value.length,
} : {})
const modelBinding = computed(() => {
  if (!current.value || mode.value !== 'model' || !estimate.value) return {}
  const n = readLlmNumber(customBillions.value)
  return estimateAttributes(estimate.value, selectedModel.value, selectedQuantization.value,
    preset.value?.parameterCount ?? (n === null ? undefined : Math.round(n * 1e9)))
})
useAgentDocument(() => {
  ready.value = false
  search.value = ''
})

const resultsTable = useTemplateRef('resultsTable')
const modelHeading = useTemplateRef<HTMLHeadingElement>('modelHeading')
const copyState = ref<'copied' | 'copyError'>()
let copyRevision = 0
watch([results, mode], () => {
  copyRevision++
  copyState.value = undefined
}, { flush: 'sync' })
onBeforeUnmount(() => { copyRevision++ })

async function viewCalculation(model: ModelPreset, quantization: WeightQuantization) {
  openCalculation(model, quantization)
  await nextTick()
  modelHeading.value?.focus()
}

async function copyResults() {
  if (!results.value.length) return
  const revision = ++copyRevision
  const records = results.value.map(rowValues)
  const text = [columns.map(column => copy.value[column]).join('\t'),
    ...records.map(record => columns.map(column => record[column]).join('\t')),
  ].join('\n')
  try {
    await navigator.clipboard.writeText(text)
    if (revision === copyRevision) copyState.value = 'copied'
  }
  catch {
    if (revision === copyRevision) copyState.value = 'copyError'
  }
}
</script>

<template>
  <ToolsTransformToolPage
    class="llm-page" :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/developer-tools"
    :data-agent-tool="id" :data-agent-mode="pageMode" :data-agent-version="agentContractVersion"
    :data-agent-state="agentState" :data-agent-error="agentState === 'error' ? 'invalid_input' : undefined"
    :data-agent-input-revision="revision" :data-agent-execution-id="revision" :data-agent-execution-revision="revision"
    :data-agent-calculation-mode="mode" v-bind="resultBinding"
  >
    <p class="llm-local"><UIcon name="i-lucide-lock-keyhole" aria-hidden="true" />{{ t('common.processedLocally') }}</p>
    <UTabs
      v-model="mode" data-agent-id="mode" :data-agent-value="mode" :items="tabs" :aria-label="copy.mode" color="neutral" size="lg"
      :ui="{ list: 'grid grid-cols-2 w-full sm:w-fit self-start overflow-x-clip', trigger: 'min-h-10 min-w-0', label: 'whitespace-normal text-center wrap-break-word', content: 'min-w-0' }"
    >
      <template #default="{ item }"><span :data-agent-option="item.value">{{ item.label }}</span></template>
      <template #content="{ item }">
        <div class="llm-workbench">
          <div class="llm-panel llm-inputs">
            <section v-if="item.value === 'model'" aria-labelledby="llm-model-settings">
              <h2 id="llm-model-settings" ref="modelHeading" tabindex="-1">{{ copy.modelConfig }}</h2>
              <UFormField :label="copy.preset">
                <USelect v-model="selectedModel" data-agent-id="selectedModel" :data-agent-value="selectedModel" :items="presetOptions" :ui="selectUi" class="llm-select">
                  <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                </USelect>
              </UFormField>
              <UFormField v-if="!preset" :label="copy.parametersInput" :error="rangeError(customBillions, customParameterRange, { optional: ggufOverride !== '' })">
                <UInput v-model.number="customBillions" data-agent-id="customBillions" type="number" v-bind="customParameterRange" step="any" inputmode="decimal" class="w-full" />
              </UFormField>
              <UFormField :label="copy.quantization">
                <USelect v-model="selectedQuantization" data-agent-id="selectedQuantization" :data-agent-value="selectedQuantization" :items="[...(preset?.supportedQuantizations ?? weightQuantizations)]" :ui="selectUi" class="llm-select">
                  <template #item-label="{ item: option }"><span :data-agent-option="option">{{ option }}</span></template>
                </USelect>
              </UFormField>
              <UFormField :label="copy.override" :help="copy.overrideHelp" :error="rangeError(ggufOverride, limits.override, { optional: true })">
                <UInput v-model="ggufOverride" data-agent-id="ggufOverride" inputmode="decimal" maxlength="32" autocomplete="off" class="w-full" />
              </UFormField>
              <details class="llm-advanced" :open="!preset">
                <summary>{{ copy.advanced }} · {{ copy.architecture }}</summary>
                <dl v-if="preset" class="llm-architecture">
                  <div v-for="field in architectureFields" :key="field.key">
                    <dt>{{ copy[field.label] }}</dt><dd>{{ preset.kv[field.key] }}</dd>
                  </div>
                  <div><dt>{{ copy.maxContext }}</dt><dd>{{ formatNumber(preset.kv.maxContextLength) }}</dd></div>
                </dl>
                <div v-else class="llm-advanced-fields">
                  <UFormField :label="copy.attention">
                    <USelect v-model="customAttention" data-agent-id="customAttention" :data-agent-value="customAttention" :items="attentionOptions" :ui="selectUi" class="llm-select">
                      <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                    </USelect>
                  </UFormField>
                  <template v-if="customAttention === 'full'">
                    <UFormField
                      v-for="field in architectureFields" :key="field.key" :label="copy[field.label]"
                      :error="rangeError(customArchitecture[field.key], field.range, { whole: true })"
                    >
                      <UInput v-model.number="customArchitecture[field.key]" :data-agent-id="field.key" type="number" v-bind="field.range" step="1" inputmode="numeric" class="w-full" />
                    </UFormField>
                  </template>
                </div>
              </details>
            </section>

            <section aria-labelledby="llm-hardware-settings">
              <h2 id="llm-hardware-settings">{{ copy.hardwareConfig }}</h2>
              <UFormField :label="copy.hardware">
                <USelect v-model="hardwareType" data-agent-id="hardwareType" :data-agent-value="hardwareType" :items="hardwareOptions" :ui="selectUi" class="llm-select">
                  <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                </USelect>
              </UFormField>
              <UFormField v-for="field in hardwareFields[hardwareType]" :key="field" :label="copy[field]" :error="hardwareError(field)">
                <UInput v-model.number="hardwareInputs[field]" :data-agent-id="field" type="number" v-bind="limits.memory" step="any" inputmode="decimal" class="w-full" />
              </UFormField>
              <p v-if="hardwareNote" class="llm-note">{{ hardwareNote }}</p>
            </section>

            <section aria-labelledby="llm-inference-settings">
              <h2 id="llm-inference-settings">{{ copy.inference }}</h2>
              <UFormField :label="copy.context">
                <USelect v-model="contextPreset" data-agent-id="contextPreset" :data-agent-value="contextPreset" :items="contextOptions" :ui="selectUi" class="llm-select">
                  <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                </USelect>
              </UFormField>
              <UFormField v-if="contextPreset === 'custom'" :label="copy.customContext" :error="rangeError(customContext, limits.context, { whole: true })">
                <UInput v-model.number="customContext" data-agent-id="customContext" type="number" v-bind="limits.context" step="1" inputmode="numeric" class="w-full" />
              </UFormField>
              <UFormField v-if="item.value === 'hardware'" :label="copy.cache">
                <USelect v-model="cacheSetting" data-agent-id="cacheSetting" :data-agent-value="cacheSetting" :items="cacheOptions" :ui="selectUi" class="llm-select">
                  <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                </USelect>
              </UFormField>
              <template v-if="item.value === 'model' || cacheSetting === 'advanced'">
                <div class="llm-cache-fields">
                  <UFormField :label="copy.keyPrecision">
                    <USelect v-model="keyPrecision" data-agent-id="keyPrecision" :data-agent-value="keyPrecision" :items="[...cachePrecisions]" :ui="selectUi" class="llm-select">
                      <template #item-label="{ item: option }"><span :data-agent-option="option">{{ option }}</span></template>
                    </USelect>
                  </UFormField>
                  <UFormField :label="copy.valuePrecision">
                    <USelect v-model="valuePrecision" data-agent-id="valuePrecision" :data-agent-value="valuePrecision" :items="[...cachePrecisions]" :ui="selectUi" class="llm-select">
                      <template #item-label="{ item: option }"><span :data-agent-option="option">{{ option }}</span></template>
                    </USelect>
                  </UFormField>
                </div>
                <p class="llm-note">{{ copy.cacheHelp }}</p>
              </template>
              <div class="llm-overhead">
                <div><label for="llm-overhead">{{ copy.overhead }}</label><output for="llm-overhead">{{ percent }}</output></div>
                <input
                  id="llm-overhead" v-model.number="overheadPercent" data-agent-id="overheadPercent" type="range"
                  v-bind="limits.overhead" step="1" :aria-valuetext="percent" aria-describedby="llm-overhead-help"
                >
                <p id="llm-overhead-help" class="llm-note">{{ copy.overheadHelp }}</p>
              </div>
            </section>
          </div>

          <div class="llm-output" :data-agent-id="current ? 'result' : undefined" v-bind="{ ...resultBinding, ...modelBinding }">
            <section v-if="item.value === 'hardware'" class="llm-panel llm-results" aria-labelledby="llm-results-title" :aria-busy="!ready">
              <div class="llm-results-heading">
                <div>
                  <h2 id="llm-results-title">{{ copy.results }}</h2>
                  <p>{{ copy.catalog }} <span class="llm-count">{{ tp(`tools.${id}.ui.catalogCount`, localLlmModels.length) }}</span></p>
                </div>
                <span v-if="available !== null" class="llm-capacity"><span>{{ copy.available }}</span> <strong data-available>{{ formatMemory(available) }}</strong></span>
              </div>

              <div class="llm-filters">
                <UFormField :label="copy.search">
                  <UInput v-model="search" data-agent-id="search" type="search" :placeholder="copy.searchPlaceholder" icon="i-lucide-search" maxlength="120" autocomplete="off" class="w-full" />
                </UFormField>
                <UFormField :label="copy.quantizationFilter">
                  <USelect v-model="quantizationFilter" data-agent-id="quantizationFilter" :data-agent-value="quantizationFilter" :items="quantizationOptions" :ui="selectUi" class="llm-select">
                    <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                  </USelect>
                </UFormField>
                <UFormField :label="copy.fitFilter">
                  <USelect v-model="fitFilter" data-agent-id="fitFilter" :data-agent-value="fitFilter" :items="fitOptions" :ui="selectUi" class="llm-select">
                    <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                  </USelect>
                </UFormField>
                <UFormField :label="copy.sort">
                  <USelect v-model="sort" data-agent-id="sort" :data-agent-value="sort" :items="sortOptions" :ui="selectUi" class="llm-select">
                    <template #item-label="{ item: option }"><span :data-agent-option="option.value">{{ option.label }}</span></template>
                  </USelect>
                </UFormField>
              </div>

              <template v-if="ready && validSettings">
                <div class="llm-summaries">
                  <template v-for="(candidate, kind) in summaries" :key="kind">
                    <button
                      v-if="candidate" type="button" class="llm-summary llm-summary-link" :data-summary="kind"
                      :aria-label="`${copy.summary[kind]}. ${fill(copy.viewSummary, { model: candidate.model.name, quantization: candidate.quantization })}`"
                      @click="resultsTable?.reveal(candidate.id)"
                    >
                      <span>{{ copy.summary[kind] }}</span>
                      <strong>{{ candidate.model.name }}</strong>
                      <span class="llm-summary-meta">{{ candidate.quantization }} · {{ formatMemory(candidate.estimate.totalGiB) }}</span>
                    </button>
                    <div v-else class="llm-summary" :data-summary="kind">
                      <span>{{ copy.summary[kind] }}</span><strong>{{ copy.noSummary }}</strong>
                    </div>
                  </template>
                </div>
                <p class="llm-precision-note">{{ copy.precisionNote }}</p>
                <div v-if="results.length" class="llm-toolbar">
                  <p role="status">{{ tp(`tools.${id}.ui.matches`, results.length) }}</p>
                  <UButton v-if="!isAgentMode" type="button" icon="i-lucide-copy" color="neutral" variant="outline" @click="copyResults">{{ copy.copy }}</UButton>
                </div>
                <p v-if="copyState" class="llm-copy-status" :role="copyState === 'copyError' ? 'alert' : 'status'">{{ copy[copyState] }}</p>
                <LocalLlmHardwareResultsTable
                  v-if="results.length" ref="resultsTable" :rows="results" labelled-by="llm-results-title" catalog @view="viewCalculation"
                />
                <div v-else class="llm-empty" role="status">
                  <strong>{{ copy.empty }}</strong>
                  <ul><li v-for="suggestion in copy.suggestions" :key="suggestion">{{ suggestion }}</li></ul>
                </div>
              </template>
              <div v-else-if="ready" class="llm-empty" role="status">{{ copy.invalidSettings }}</div>
            </section>

            <template v-else>
              <section class="llm-panel llm-results" aria-labelledby="llm-estimate-title" :aria-busy="!ready">
                <div class="llm-results-heading">
                  <div>
                    <h2 id="llm-estimate-title">{{ copy.estimate }}</h2>
                    <p>{{ preset?.name ?? copy.custom }} · {{ selectedQuantization }}</p>
                  </div>
                  <UBadge
                    v-if="estimate" v-bind="fitBadge(estimate.status)" :data-estimate-fit="estimate.status"
                  >
                    {{ copy.status[estimate.status] }}
                  </UBadge>
                </div>
                <LocalLlmHardwareMemoryBreakdown v-if="estimate" :estimate="estimate" :model="preset" />
              </section>
              <section class="llm-panel llm-results" aria-labelledby="llm-comparison-title" :aria-busy="!ready">
                <h2 id="llm-comparison-title">{{ copy.comparison }}</h2>
                <LocalLlmHardwareResultsTable v-if="comparison.length" :rows="comparison" labelled-by="llm-comparison-title" :selected="selectedQuantization" />
              </section>
            </template>
          </div>
        </div>
      </template>
    </UTabs>

    <ToolStory v-if="!isAgentMode" :story="tool.story" class="llm-story" />
    <ToolsFacts v-if="!isAgentMode" :id="id" :omit="['how']" />
    <section v-if="!isAgentMode" class="llm-guide" aria-labelledby="llm-guide-title">
      <h2 id="llm-guide-title">{{ content.guideTitle }}</h2>
      <ol><li v-for="step in content.steps" :key="step">{{ step }}</li></ol>
      <div v-for="section in content.sections" :key="section.title">
        <h3>{{ section.title }}</h3>
        <p>{{ section.body }}</p>
      </div>
    </section>
    <section v-if="!isAgentMode" :id="faqId" class="llm-guide" aria-labelledby="llm-faq-title">
      <h2 id="llm-faq-title">{{ content.faqTitle }}</h2>
      <dl><div v-for="item in content.faq" :key="item.question"><dt>{{ item.question }}</dt><dd>{{ item.answer }}</dd></div></dl>
    </section>
  </ToolsTransformToolPage>
</template>

<style scoped>
.llm-page.tool-page { max-width: 1232px; }
.llm-page :deep(.tool-page-heading) { margin-bottom: 14px; }
.llm-page p.llm-local { display: flex; align-items: center; gap: 6px; width: fit-content; margin: 0 0 16px; padding: 4px 9px; border: 1px solid var(--color-outline-variant); border-radius: 999px; background: var(--color-surface-container-low); }
.llm-local .iconify { flex: none; width: 13px; height: 13px; }
.llm-workbench { display: grid; grid-template-columns: minmax(240px, 292px) minmax(0, 1fr); gap: 16px; align-items: start; margin-top: 10px; }
.llm-panel { min-width: 0; padding: 16px; border: 1px solid var(--color-outline-variant); border-radius: 16px; background: white; box-shadow: 0 1px 5px rgb(15 23 42 / 3%); }
.llm-panel h2, .llm-guide h2 { margin: 0; color: var(--color-on-surface); font-size: 17px; line-height: 1.35; font-weight: 650; }
.llm-inputs { display: grid; gap: 16px; }
.llm-inputs > section { display: grid; gap: 10px; min-width: 0; }
.llm-inputs > section + section { padding-top: 15px; border-top: 1px solid var(--color-outline-variant); }
.llm-panel :deep(.llm-select) { width: 100%; min-width: 0; min-height: 36px; text-align: start; }
.llm-panel :deep(.llm-select [data-slot="value"]) { white-space: normal; overflow-wrap: anywhere; text-overflow: clip; line-height: 1.25; }
.llm-panel :deep([data-slot="label"]) { white-space: normal; overflow-wrap: anywhere; }
.llm-panel p.llm-note, .llm-panel p.llm-precision-note { font-size: 12px; }
.llm-cache-fields, .llm-advanced-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; align-items: start; }
.llm-advanced-fields > :first-child { grid-column: 1 / -1; }
.llm-overhead > div { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px; }
.llm-overhead label { font-weight: 500; }
.llm-overhead output { flex: none; color: var(--color-primary); font-weight: 650; font-variant-numeric: tabular-nums; }
.llm-overhead input { display: block; width: 100%; height: 33px; accent-color: var(--color-primary); cursor: pointer; }
.llm-advanced summary { padding-block: 6px; color: var(--color-secondary); font-size: 13px; font-weight: 600; cursor: pointer; }
.llm-advanced-fields, .llm-architecture { margin-top: 6px; }
.llm-architecture { display: grid; gap: 6px; font-size: 12px; }
.llm-architecture > div { display: flex; justify-content: space-between; gap: 10px; }
.llm-architecture dt { color: var(--color-secondary); }
.llm-architecture dd { margin: 0; font-weight: 650; font-variant-numeric: tabular-nums; }
.llm-output { display: grid; gap: 12px; min-width: 0; }
.llm-results { display: grid; gap: 12px; }
.llm-results-heading { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: start; gap: 8px 14px; }
.llm-results-heading > div { min-width: 0; }
.llm-results-heading h2 + p { margin-top: 4px; }
.llm-count { margin-inline-start: 4px; color: var(--color-on-surface); font-weight: 600; white-space: nowrap; }
.llm-capacity { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 7px; padding: 5px 8px; border-radius: 8px; background: var(--color-surface-container-low); color: var(--color-secondary); font-size: 12px; }
.llm-capacity strong { color: var(--color-on-surface); font-variant-numeric: tabular-nums; }
.llm-filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 10px; align-items: start; }
.llm-summaries { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.llm-summary { display: grid; align-content: start; gap: 3px; min-width: 0; padding: 10px; border: 1px solid var(--color-outline-variant); border-radius: 10px; background: var(--color-surface-container-low); color: var(--color-secondary); text-align: start; font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
.llm-summary strong { color: var(--color-on-surface); font-size: 13px; font-weight: 650; }
.llm-summary-link { cursor: pointer; }
.llm-summary-link:hover { border-color: var(--color-primary); }
.llm-summary-meta { font-variant-numeric: tabular-nums; }
.llm-toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.llm-toolbar :deep(button) { max-width: 100%; min-height: 36px; white-space: normal; text-align: start; }
.llm-empty { padding: 12px; border-radius: 10px; background: var(--color-surface-container-low); color: var(--color-secondary); font-size: 13px; }
.llm-empty strong { color: var(--color-on-surface); }
.llm-empty ul { margin-top: 6px; padding-inline-start: 17px; list-style: disc; }
.llm-copy-status[role="alert"] { color: var(--color-error); }
.llm-story { max-width: 960px; margin-inline: auto; }
.llm-guide { display: grid; gap: 12px; max-width: 960px; margin: 26px auto 0; padding-top: 19px; border-top: 1px solid var(--color-outline-variant); overflow-wrap: anywhere; }
.llm-guide h3, .llm-guide dt { margin: 0 0 3px; font-size: 14px; font-weight: 650; }
.llm-guide p, .llm-guide li, .llm-guide dd { color: var(--color-secondary); font-size: 13px; line-height: 1.6; }
.llm-guide ol { padding-inline-start: 20px; list-style: decimal; }
.llm-guide dl { display: grid; gap: 12px; }
.llm-guide dd { margin: 0; }
@media (min-width: 1200px) {
  .llm-filters { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (max-width: 1023px) {
  .llm-workbench { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 639px) {
  .llm-panel { padding: 12px; }
  .llm-summaries { grid-template-columns: minmax(0, 1fr); }
  .llm-panel :deep(.llm-select), .llm-toolbar :deep(button), .llm-panel :deep(input[data-slot="base"]) { min-height: 44px; }
}
</style>
