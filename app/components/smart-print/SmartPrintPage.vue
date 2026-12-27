<script setup lang="ts">
import { agentContractVersion, type AgentToolState } from '~/agent/contract'
import { printModes as modes, printOrientations } from '~/processing/smart-print/constraints'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import ToolStory from '~/components/tools/ToolStory.vue'
import PrintPreview from '~/components/smart-print/PrintPreview.vue'
import PrintImageList from '~/components/smart-print/PrintImageList.vue'
import type { PrintPreviewImage } from '~/utils/smart-print-display'

const props = defineProps<{ toolId: 'smart-print' | 'save-your-paper' | 'chinese-homework-printer' }>()
const { t, tp, messages } = useI18n()
const copy = computed(() => messages.value.pages.smartPrint)
const tool = computed(() => messages.value.tools[props.toolId])
const content = computed(() => tool.value.content)
const category = useCategoryCopy('document-tools')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
const { outputBytes, margin, gap, images, issues, reading, completed, total, mode, orientation, marginInput, gapInput, layoutState, qualityById, veryLowCount, smallMargin, maxImages, maxBytes, addFiles, invalid, remove, move, reorder, rotate, clear, cancel, canExport, exporting, exportChanged, exportError, downloadStarted, downloadPdf, cancelExport } = useSmartPrint()
const previewImages = computed<Record<string, PrintPreviewImage>>(() => Object.fromEntries(images.value.map(({ id, name, previewUrl }) => [id, { name, previewUrl }])))
const marginField = useTemplateRef<HTMLInputElement>('marginField')
const gapField = useTemplateRef<HTMLInputElement>('gapField')
const controlId = useId()
const pickerKey = ref(0)
const { mode: documentMode, isAgentMode } = useAgentMode()
const mounted = ref(false)
const revision = ref(0)
const layoutId = ref(0)
const executionId = ref(0)
const cancelled = ref(false)
const order = computed(() => images.value.map(image => image.serial).join(','))
const rotations = computed(() => images.value.map(image => `${image.serial}:${image.rotation}`).join(','))
const pages = computed(() => layoutState.value.result?.pages.length ?? 0)
const snapshot = () => ({
  'data-agent-input-revision': revision.value,
  'data-agent-execution-id': executionId.value,
  'data-agent-layout-id': layoutId.value,
  'data-agent-applied-order': order.value,
  'data-agent-applied-mode': mode.value,
  'data-agent-applied-orientation': orientation.value,
  'data-agent-applied-margin': margin.value,
  'data-agent-applied-gap': gap.value,
  'data-agent-applied-rotations': rotations.value,
  'data-agent-page-count': pages.value,
})
const task = shallowRef<ReturnType<typeof snapshot>>()
const failed = computed(() => issues.value.length || layoutState.value.error ? 'invalid_input'
  : exportError.value === 'pdfDownloadFailed' ? 'download_start_failed' : exportError.value ? 'processing_failed' : undefined)
const state = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (failed.value) return 'error'
  if (cancelled.value) return 'cancelled'
  if (exporting.value) return 'processing'
  if (!images.value.length) return 'idle'
  if (!downloadStarted.value) return 'ready'
  return task.value?.['data-agent-layout-id'] === layoutId.value && task.value['data-agent-input-revision'] === revision.value
    && outputBytes.value ? 'completed' : 'stale'
})
const resultBinding = computed(() => state.value === 'completed'
  ? { ...task.value, 'data-agent-output-bytes': outputBytes.value, 'data-agent-outcome': 'pdf' } : {})
const blocked = computed(() => !canExport.value || (isAgentMode.value && (issues.value.length > 0 || cancelled.value)))

watch([images, mode, orientation, margin, gap], () => {
  layoutId.value++
  task.value = undefined
  cancelled.value = false
}, { flush: 'sync' })
watch(order, () => { if (!reading.value) revision.value++ }, { flush: 'sync' })

function selectImages(files: File[]) {
  revision.value++
  cancelled.value = false
  if (isAgentMode.value) cancelExport()
  return addFiles(files)
}
function rejectImages(selection: Parameters<typeof invalid>[0]) {
  revision.value++
  cancelled.value = false
  if (isAgentMode.value) cancelExport()
  invalid(selection)
}
function clearImages() {
  if (!images.value.length) revision.value++
  clear()
  cancelled.value = false
  pickerKey.value++
}
function stopReading() { cancel(); cancelled.value = true }
function stopExport() { cancelExport(); cancelled.value = true }
function exportPdf() {
  if (blocked.value) return
  executionId.value++
  task.value = snapshot()
  return downloadPdf()
}
onMounted(() => { mounted.value = true })
useAgentDocument(clearImages)
const settingsError = computed(() => layoutState.value.error ? copy.value[layoutState.value.error] : '')
watchEffect(() => {
  marginField.value?.setCustomValidity(layoutState.value.error === 'margin' ? settingsError.value : '')
  gapField.value?.setCustomValidity(['gap', 'layout'].includes(layoutState.value.error ?? '') ? settingsError.value : '')
})
</script>

<template>
  <TransformToolPage :title="toolId === 'smart-print' ? copy.heading : tool.name" :description="tool.description" :category-name="category.name" category-path="/document-tools">
    <div v-if="!isAgentMode && (toolId === 'smart-print' || toolId === 'save-your-paper')" class="smart-print-brand">
      <span v-if="toolId === 'smart-print'">Smart Print · Save Your Paper</span>
      <span>{{ copy.tagline }}</span>
    </div>
    <div
      class="smart-print-workspace"
      :data-agent-tool="toolId" :data-agent-version="agentContractVersion" :data-agent-mode="documentMode"
      :data-agent-input-revision="revision" :data-agent-execution-id="executionId"
      :data-agent-execution-revision="task?.['data-agent-input-revision']"
      :data-agent-state="state" :data-agent-error="failed"
      :data-agent-order="order" :data-agent-file-count="images.length" :data-agent-issue-count="issues.length"
      :data-agent-layout-id="layoutId" :data-agent-page-count="pages"
      :data-agent-effective-mode="mode" :data-agent-effective-orientation="orientation"
      :data-agent-effective-margin="Number.isFinite(margin) ? margin : undefined"
      :data-agent-effective-gap="Number.isFinite(gap) ? gap : undefined"
      :data-agent-effective-rotations="rotations"
      :data-agent-very-low-count="veryLowCount" :data-agent-small-margin="smallMargin"
      v-bind="resultBinding"
    >
      <div class="smart-print-operations">
      <section class="smart-print-input" :aria-label="copy.upload">
        <div class="smart-print-section-heading">
          <h2>{{ copy.upload }}</h2>
          <button v-if="images.length || reading || issues.length" type="button" class="tool-page-button tool-page-button-quiet" data-agent-id="clear" @click="clearImages">{{ copy.clear }}</button>
        </div>
        <div class="smart-print-entry">
          <FilePicker
            :key="pickerKey"
            :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            multiple :paste="!isAgentMode" :local-only="true" :disabled="reading" :max-files="maxImages" :max-file-size="maxBytes"
            :primary-text="images.length ? copy.add : ('drop' in content ? content.drop : copy.drop)" :detail-text="copy.limits" :trust-text="copy.privacy"
            @select="selectImages" @invalid="rejectImages"
          />
        </div>
        <div v-if="reading" class="smart-print-reading" role="status" aria-live="polite">
          <span>{{ t('pages.smartPrint.reading', { done: completed, total }) }}</span>
          <button type="button" class="tool-page-button tool-page-button-quiet" data-agent-id="cancel-reading" @click="stopReading">{{ t('common.cancel') }}</button>
        </div>
        <ul v-if="issues.length" class="smart-print-errors" role="alert">
          <li v-for="(issue, index) in issues" :key="index"><span v-if="issue.name">{{ issue.name }}: </span>{{ copy[issue.code] }}</li>
        </ul>
        <div v-if="images.length" class="smart-print-list-heading">
          <h2>{{ copy.uploaded }}</h2><span>{{ tp('pages.smartPrint.imageCount', images.length) }} / {{ maxImages }}</span>
        </div>
        <PrintImageList v-if="images.length" :images="images" :qualities="qualityById" @remove="remove" @move="move" @reorder="reorder" @rotate="rotate" />
      </section>
      <section class="smart-print-settings" :aria-labelledby="`${controlId}-settings`">
        <h2 :id="`${controlId}-settings`">{{ copy.settings }}</h2>
        <form @submit.prevent>
          <fieldset class="smart-print-fieldset">
            <legend>{{ copy.mode }}</legend>
            <div class="smart-print-modes">
              <label v-for="choice in modes" :key="choice" :data-agent-id="`mode-${choice}`" :class="{ selected: mode === choice }">
                <input v-model="mode" :data-agent-id="`option-${choice}`" type="radio" :name="`${controlId}-mode`" :value="choice">
                <span>{{ choice === 'auto' ? copy.auto : t('pages.smartPrint.perPage', { count: choice }) }}</span>
              </label>
            </div>
          </fieldset>
          <div class="smart-print-paper"><span>{{ copy.paper }}</span><strong>A4 <span>{{ orientation === 'portrait' ? '210 × 297' : '297 × 210' }} mm</span></strong></div>
          <fieldset class="smart-print-fieldset">
            <legend>{{ copy.orientation }}</legend>
            <div class="smart-print-orientation">
              <label v-for="choice in printOrientations" :key="choice" :data-agent-id="`orientation-${choice}`" :class="{ selected: orientation === choice }">
                <input v-model="orientation" :data-agent-id="`option-${choice}`" type="radio" :name="`${controlId}-orientation`" :value="choice"><span>{{ copy[choice] }}</span>
              </label>
            </div>
          </fieldset>
          <div class="smart-print-measurements">
            <label :for="`${controlId}-margin`">{{ copy.margins }}<span><input :id="`${controlId}-margin`" ref="marginField" data-agent-id="margin" :value="marginInput" type="number" min="0" max="104.99999999999999" step="any" required :aria-invalid="layoutState.error === 'margin'" :aria-describedby="`${controlId}-hint`" @input="marginInput = ($event.target as HTMLInputElement).value">mm</span></label>
            <label :for="`${controlId}-gap`">{{ copy.spacing }}<span><input :id="`${controlId}-gap`" ref="gapField" data-agent-id="gap" :value="gapInput" type="number" min="0" step="any" required :aria-invalid="layoutState.error === 'gap' || layoutState.error === 'layout'" :aria-describedby="`${controlId}-hint`" @input="gapInput = ($event.target as HTMLInputElement).value">mm</span></label>
          </div>
          <p :id="`${controlId}-hint`" class="smart-print-hint">{{ copy.parameterHint }}</p>
          <p v-if="settingsError" class="smart-print-setting-error" role="alert">{{ settingsError }}</p>
        </form>
        <div class="smart-print-summary" role="status" aria-live="polite" aria-atomic="true">
          <template v-if="images.length">
            <div><span>{{ tp('pages.smartPrint.imageCount', images.length) }}</span><strong v-if="layoutState.result" data-page-count>{{ tp('common.pageCount', layoutState.result.pages.length) }}</strong><strong v-else>{{ copy.unavailable }}</strong></div>
            <p>A4 · {{ copy[orientation] }} · {{ mode === 'auto' ? copy.auto : t('pages.smartPrint.perPage', { count: mode }) }}</p>
          </template>
          <p v-else>{{ copy.empty }}</p>
        </div>
        <div class="smart-print-export" :aria-busy="exporting">
          <p v-if="veryLowCount" class="smart-print-quality-warning" data-quality-warning role="status">{{ tp('pages.smartPrint.lowDpiWarning', veryLowCount) }}</p>
          <p v-if="smallMargin" class="smart-print-export-hint" data-small-margin>{{ copy.smallMargin }}</p>
          <button type="button" class="tool-page-button tool-page-button-primary smart-print-download" :disabled="blocked" data-download-pdf :data-agent-id="images.length ? 'download' : undefined" v-bind="resultBinding" @click="exportPdf"><UIcon :name="exporting ? 'i-lucide-loader-circle' : 'i-lucide-download'" :class="{ 'smart-print-spinner': exporting }" aria-hidden="true" />{{ exporting ? copy.pdfGenerating : copy.downloadPdf }}</button>
          <button v-if="exporting" type="button" class="tool-page-button tool-page-button-quiet" data-agent-id="cancel" @click="stopExport">{{ t('common.cancel') }}</button>
          <p v-if="exporting || downloadStarted" :data-agent-id="state === 'completed' ? 'result' : undefined" v-bind="resultBinding" role="status" aria-live="polite">{{ exporting ? copy.pdfGenerating : copy.pdfDownloaded }}</p>
          <p v-else-if="exportChanged" role="status">{{ t('common.exportAgain') }}</p>
          <p v-if="exportError" class="smart-print-setting-error" role="alert">{{ t(`pages.smartPrint.${exportError}`) }}</p>
          <p class="smart-print-export-hint">{{ copy.pdfSnapshot }}</p>
          <p class="smart-print-export-hint">{{ copy.printActualSize }}</p>
          <p class="smart-print-export-hint">{{ copy.qualityHint }}</p>
        </div>
      </section>
      </div>
      <PrintPreview data-agent-id="preview" :result="layoutState.result" :images="previewImages" :error="images.length ? settingsError : ''" />
    </div>
    <ToolStory v-if="!isAgentMode && 'story' in tool" :story="tool.story" />
    <section v-if="!isAgentMode" class="smart-print-help" :aria-labelledby="`${controlId}-how`">
      <h2 :id="`${controlId}-how`">{{ content.howTitle }}</h2>
      <ol><li v-for="(step, key) in content.steps" :key="key">{{ step }}</li></ol>
      <p>{{ copy.previewNote }}</p>
      <template v-if="'why' in content">
        <h2>{{ content.whyTitle }}</h2>
        <ul><li v-for="(reason, key) in content.why" :key="key">{{ reason }}</li></ul>
      </template>
      <h2>{{ content.faqTitle }}</h2>
      <dl class="smart-print-faq"><div v-for="(item, key) in content.faq" :key="key"><dt>{{ item.question }}</dt><dd>{{ item.answer }}</dd></div></dl>
    </section>
    <ToolsFacts v-if="!isAgentMode" :id="toolId" :omit="['how']" />
    <ToolsGuide v-if="!isAgentMode" :id="toolId" />
  </TransformToolPage>
</template>

<style scoped>
.smart-print-brand { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin: -8px 0 16px; color: var(--color-secondary); font-size: 12px; }
.smart-print-brand > span:first-child { color: var(--color-primary-container); font-weight: 600; }
.smart-print-workspace { display: grid; grid-template-columns: minmax(300px, .85fr) minmax(0, 1.3fr); align-items: start; gap: 24px; width: 100%; max-width: 960px; margin-inline: auto; }
.smart-print-operations { min-width: 0; display: grid; gap: 24px; }
.smart-print-input, .smart-print-entry { min-width: 0; width: 100%; max-width: 960px; margin-inline: auto; }
.smart-print-section-heading, .smart-print-list-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; margin-bottom: 12px; }
h2 { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.5; }
.smart-print-section-heading button { padding: 6px 10px; }
.smart-print-settings { min-width: 0; padding: 22px; border: 1px solid var(--color-outline-variant); border-radius: 20px; background: #fff; box-shadow: 0 2px 10px rgb(15 23 42 / 2%); }
.smart-print-settings > h2 { margin-bottom: 22px; }
.smart-print-fieldset { margin: 0 0 22px; padding: 0; min-width: 0; border: 0; }
.smart-print-fieldset legend, .smart-print-paper > span { margin-bottom: 10px; padding: 0; font-size: 13px; font-weight: 500; }
.smart-print-modes, .smart-print-orientation { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }
.smart-print-modes label:first-child { grid-column: 1 / -1; }
.smart-print-modes label, .smart-print-orientation label { display: flex; align-items: center; justify-content: center; position: relative; min-width: 0; min-height: 44px; padding: 8px; border: 1px solid var(--color-outline-variant); border-radius: 9px; font-size: 12px; line-height: 18px; text-align: center; cursor: pointer; overflow-wrap: anywhere; }
.smart-print-modes input, .smart-print-orientation input { position: absolute; opacity: 0; width: 1px; height: 1px; }
.smart-print-modes .selected, .smart-print-orientation .selected { border-color: var(--color-primary-container); background: var(--color-primary-fixed); color: var(--color-primary-container); }
.smart-print-modes label:focus-within, .smart-print-orientation label:focus-within { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.smart-print-paper { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 22px; }
.smart-print-paper > span { margin: 0; }.smart-print-paper strong { font-size: 13px; }.smart-print-paper strong span { display: block; margin-top: 3px; font-size: 10px; font-weight: 400; color: var(--color-secondary); }
.smart-print-measurements { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.smart-print-measurements label { min-width: 0; font-size: 12px; font-weight: 500; }
.smart-print-measurements label > span { display: flex; align-items: center; gap: 6px; margin-top: 8px; color: var(--color-secondary); }
.smart-print-measurements input { width: 100%; min-width: 0; min-height: 44px; padding: 8px; border: 1px solid var(--color-outline-variant); border-radius: 9px; color: var(--color-on-surface); background: #fff; font: inherit; }
.smart-print-measurements input:focus-visible { outline: 2px solid var(--color-primary-container); outline-offset: 2px; }
.smart-print-hint { margin-top: 10px !important; font-size: 11px !important; }.smart-print-setting-error { margin-top: 10px !important; color: var(--color-error) !important; }
.smart-print-summary { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--color-outline-variant); }
.smart-print-summary > div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; font-size: 14px; }.smart-print-summary strong { color: var(--color-primary-container); }.smart-print-summary p { margin-top: 6px !important; font-size: 11px !important; }
.smart-print-export { display: grid; gap: 10px; margin-top: 20px; }.smart-print-download { width: 100%; scroll-margin-block: 100px 160px; }.smart-print-export-hint { font-size: 11px !important; }.smart-print-spinner { animation: smart-print-spin 1s linear infinite; }@keyframes smart-print-spin { to { transform: rotate(360deg); } }@media (prefers-reduced-motion: reduce) { .smart-print-spinner { animation: none; } }
.smart-print-quality-warning { padding: 10px 12px; border: 1px solid var(--color-outline-variant); border-radius: 9px; font-size: 12px !important; }
.smart-print-list-heading { margin-top: 24px; }.smart-print-list-heading > span { color: var(--color-secondary); font-size: 12px; }
.smart-print-reading { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; font-size: 12px; }.smart-print-errors { margin: 12px 0; padding-left: 20px; color: var(--color-error); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; }
.smart-print-help { margin-top: 36px; padding-top: 24px; border-top: 1px solid var(--color-outline-variant); }.smart-print-help ol { padding-left: 20px; margin: 12px 0; color: var(--color-secondary); font-size: 13px; line-height: 1.8; }.smart-print-help p { font-size: 12px; }
.smart-print-help h2:not(:first-child) { margin-top: 24px; }.smart-print-help ul { margin: 12px 0; padding-left: 20px; color: var(--color-secondary); font-size: 13px; line-height: 1.8; }.smart-print-faq { display: grid; gap: 18px; margin-top: 16px; }.smart-print-faq dt { font-size: 13px; font-weight: 600; }.smart-print-faq dd { margin: 5px 0 0; color: var(--color-secondary); font-size: 13px; line-height: 1.7; }
@media (max-width: 767px) { .smart-print-workspace { grid-template-columns: minmax(0, 1fr); gap: 24px; }.smart-print-settings { padding: 20px; }.smart-print-brand { flex-direction: column; } }
@media (max-width: 359px) { .smart-print-settings { padding: 16px; }.smart-print-measurements { gap: 8px; } }
</style>
