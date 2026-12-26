<script setup lang="ts">
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import ToolStory from '~/components/tools/ToolStory.vue'
import PrivacyRedactionLimits from '~/components/privacy/RedactionLimits.vue'
import { redactionAccept, redactionExtensions, redactionFormats } from '~/components/privacy/redaction'
import { REDACTION_LIMITS, publicRedactionError } from '~/processing/redaction/validation'

definePageMeta({ layout: 'default' })
const { t, htmlLang } = useI18n()
const tool = useLocalizedTool('sensitive-file-redactor')
const category = useCategoryCopy('privacy-tools')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
const { file, options, matches, scanResult, result, processing, stage, errorKey, confirmed, outputFormat, outputName, select, rejectSelection, scan, apply, updateMatches, download, reset, cancel } = useFileRedaction()
const pickerVersion = ref(0)
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const fileCard = useTemplateRef<HTMLElement>('fileCard')
const id = useId()
const extension = computed(() => file.value?.name.split('.').pop()?.toLowerCase() ?? '')
const fileIcon = computed(() => ['doc', 'docx'].includes(extension.value) ? 'i-lucide-file-type'
  : ['xls', 'xlsx'].includes(extension.value) ? 'i-lucide-file-spreadsheet'
    : ['json', 'csv'].includes(extension.value) ? 'i-lucide-file-json' : 'i-lucide-file-text')
const size = computed(() => {
  const bytes = file.value?.size ?? 0
  const unit = bytes < 1024 ? 0 : bytes < 1024 ** 2 ? 1 : 2
  return `${new Intl.NumberFormat(htmlLang.value, { maximumFractionDigits: unit ? 1 : 0 }).format(bytes / 1024 ** unit)} ${['B', 'KiB', 'MiB'][unit]}`
})
const canRequest = computed(() => !!file.value && options.value.detectionTypes.length > 0 && !processing.value)
const steps = ['upload', 'configure', 'review', 'export'] as const
const currentStep = computed(() => result.value ? 3 : scanResult.value ? 2 : file.value ? 1 : 0)
const errorText = computed(() => errorKey.value ? t(`pages.redaction.${['unsupported', 'emptyFile', 'selectionError', 'oneFile', 'downloadFailed'].includes(errorKey.value) ? '' : 'errors.'}${errorKey.value}`) : '')
function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) { rejectSelection(selection.code === 'count' ? 'oneFile' : selection.code === 'size' ? 'tooLarge' : 'unsupported') }
function selectionFailed() { rejectSelection('selectionError') }
async function selectFile(files: File[]) {
  try {
    if (files.length !== 1) { rejectSelection(files.length ? 'oneFile' : 'selectionError'); return }
    const selected = files[0]
    if (!(selected instanceof File) || !Number.isFinite(selected.size) || selected.size < 0) { selectionFailed(); return }
    const suffix = selected.name.split('.').pop()?.toLowerCase()
    if (!selected.name.includes('.') || !redactionExtensions.some(value => value === suffix)) { rejectSelection('unsupported'); return }
    if (!selected.size) { rejectSelection('emptyFile'); return }
    select(selected)
    await nextTick()
    fileCard.value?.focus({ preventScroll: true })
  }
  catch (cause) { rejectSelection(publicRedactionError(cause)) }
}
function browse() {
  try { const input = pickerArea.value?.querySelector<HTMLInputElement>('input[type="file"]'); if (!input) { selectionFailed(); return }; input.click() }
  catch { selectionFailed() }
}
async function removeFile(all = false) {
  reset(all); pickerVersion.value++
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
}
</script>

<template>
  <TransformToolPage :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/privacy-tools">
    <PrivacyRedactionNotice kind="file" />
    <ol class="workflow-steps" :aria-label="t('pages.redaction.workflow')">
      <li v-for="(step, index) in steps" :key="step" :class="{ 'is-current': index === currentStep }" :aria-current="index === currentStep ? 'step' : undefined"><span aria-hidden="true">{{ index + 1 }}</span>{{ t(`pages.redaction.steps.${step}`) }}</li>
    </ol>
    <form class="file-workspace" :aria-label="t('pages.redaction.fileWorkspace')" @submit.prevent="scan">
      <div ref="pickerArea" class="file-entry" :class="{ 'has-file': !!file }" @error.capture="selectionFailed">
        <FilePicker v-show="!file" :key="pickerVersion" :accept="redactionAccept" :multiple="false" :local-only="true" :disabled="processing" :max-file-size="REDACTION_LIMITS.fileBytes" :primary-text="t('pages.redaction.dropFile')" :secondary-text="t('pages.redaction.browseFiles')" :detail-text="t('pages.redaction.supportedFormats', { formats: redactionFormats })" :trust-text="t('pages.redaction.fileTrustActual')" @select="selectFile" @invalid="invalidSelection" />
      </div>
      <section v-if="file" ref="fileCard" class="selected-file" tabindex="-1" :aria-labelledby="`${id}-filename`" data-selected-file>
        <span class="file-icon"><UIcon :name="fileIcon" aria-hidden="true" /></span>
        <div class="file-info"><h2 :id="`${id}-filename`" :title="file.name">{{ file.name }}</h2><p>{{ extension.toUpperCase() }} <span aria-hidden="true">·</span> {{ size }}</p><p>{{ t('pages.redaction.fileRead') }}</p></div>
        <div class="file-actions"><button type="button" class="tool-page-button tool-page-button-quiet" :disabled="processing" @click="browse"><UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('pages.redaction.replaceFile') }}</button><button type="button" class="tool-page-button tool-page-button-quiet" @click="removeFile()">{{ t('pages.redaction.removeFile') }}</button></div>
      </section>
      <p class="file-limits">{{ t('pages.redaction.fileLimitsActual') }}</p>
      <PrivacyRedactionLimits kind="file" />
      <PrivacyRedactionOptions v-model="options" :disabled="processing" />
      <div class="scan-actions"><button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!canRequest"><UIcon name="i-lucide-scan-text" aria-hidden="true" />{{ t('pages.redaction.scan') }}</button><button v-if="processing" type="button" class="tool-page-button tool-page-button-quiet" @click="cancel">{{ t('common.cancel') }}</button></div>
      <div v-if="scanResult?.warnings.length" class="file-warnings" role="note"><p v-for="warning in scanResult.warnings" :key="warning">{{ t(`pages.redaction.warnings.${warning}`) }}</p></div>
      <label v-if="scanResult?.confirmation" class="rebuild-confirmation"><input v-model="confirmed" type="checkbox" :disabled="processing"><span>{{ scanResult.confirmation === 'docx' ? t('pages.redaction.confirmDoc') : scanResult.confirmation === 'json' ? t('pages.redaction.confirmJson') : t('pages.redaction.confirmRebuild') }}</span></label>
      <PrivacyRedactionReview :state="processing ? 'scanning' : errorKey ? 'error' : result ? 'completed' : scanResult ? 'review' : file ? 'selected' : 'empty'" :matches="matches" :error="errorText" :disabled="processing" :apply-disabled="!!scanResult?.confirmation && !confirmed" :busy-text="stage === 'apply' ? t('pages.redaction.applying') : t('pages.redaction.scanningFile')" @update:matches="updateMatches" @apply="apply" @cancel="cancel" @retry="file ? scan() : browse()" />
      <section class="export-panel" :aria-labelledby="`${id}-export`">
        <h2 :id="`${id}-export`">{{ t('pages.redaction.exportTitle') }}</h2>
        <p v-if="file" class="output-format">{{ t('pages.redaction.outputFormat', { format: outputFormat.toUpperCase() }) }}</p>
        <dl><div><dt>{{ t('pages.redaction.originalName') }}</dt><dd :title="file?.name">{{ file?.name || t('pages.redaction.noFile') }}</dd></div><div><dt>{{ t('pages.redaction.outputName') }}</dt><dd :title="outputName || undefined" data-output-name>{{ outputName || t('pages.redaction.noFile') }}</dd></div></dl>
        <p v-if="result" class="preview-caption">{{ t('pages.redaction.previewExcerpt') }}</p>
        <textarea v-if="result" :value="result.preview" class="file-output-preview" readonly :aria-label="t('pages.redaction.previewExcerpt')" spellcheck="false" />
        <div class="export-actions"><button type="button" class="tool-page-button tool-page-button-primary" :disabled="!result || processing" @click="download"><UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.redaction.download') }}</button><button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!file" @click="removeFile(true)">{{ t('pages.redaction.anotherFile') }}</button></div>
        <p v-if="result" role="status">{{ t('pages.redaction.fileDone') }}</p>
        <p>{{ t('pages.redaction.exportNote') }}</p>
      </section>
    </form>
    <PrivacyRedactionOffline />
    <ToolStory :story="tool.story" />
    <ToolsFacts id="sensitive-file-redactor" :omit="['how']" />
    <PrivacyRedactionContent kind="file" />
  </TransformToolPage>
</template>

<style scoped>
.workflow-steps { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; padding: 0; margin: 0 0 18px; list-style: none; }
.workflow-steps li { display: flex; align-items: center; gap: 8px; min-width: 0; color: var(--color-secondary); font-size: 12px; line-height: 20px; overflow-wrap: anywhere; }
.workflow-steps li > span { display: grid; place-items: center; flex: 0 0 auto; width: 26px; height: 26px; border: 1px solid var(--color-outline-variant); border-radius: 50%; font-variant-numeric: tabular-nums; }
.workflow-steps .is-current { color: var(--color-primary); font-weight: 600; }
.workflow-steps .is-current > span { color: var(--color-on-primary); border-color: var(--color-primary); background: var(--color-primary); }
.file-workspace { display: grid; gap: 18px; }
.file-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.file-entry.has-file { display: none; }
.selected-file { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; min-width: 0; padding: 20px; border: 1px solid var(--color-outline-variant); border-radius: 17px; background: var(--color-surface-container-lowest); }
.file-icon { display: grid; place-items: center; flex: 0 0 auto; width: 46px; height: 54px; border-radius: 12px; color: var(--color-primary); background: var(--color-primary-fixed); }
.file-icon .iconify { width: 24px; height: 24px; }
.file-info { min-width: 0; flex: 1 1 180px; }
.file-info h2 { margin: 0 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; line-height: 22px; font-weight: 600; }
.file-info p { font-size: 12px; font-variant-numeric: tabular-nums; }
.file-actions, .export-actions, .scan-actions { display: flex; flex-wrap: wrap; gap: 4px 8px; }
.file-actions { flex: 0 0 auto; max-width: 100%; }
.file-error { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 14px; border: 1px solid var(--color-error-container); border-radius: 12px; }
.file-error > .iconify { flex: 0 0 auto; width: 16px; height: 16px; color: var(--color-error); }
.file-error p { flex: 1 1 180px; color: var(--color-error); }
.file-limits { font-size: 12px; }
.action-notice { padding: 12px 14px; border-left: 2px solid var(--color-primary); background: var(--color-primary-fixed); border-radius: 0 8px 8px 0; }
.export-panel { min-width: 0; padding: 20px; border: 1px solid var(--color-outline-variant); border-radius: 17px; background: var(--color-surface-container-lowest); }
.export-panel h2 { margin: 0 0 16px; font-size: 15px; line-height: 22px; font-weight: 600; }
.export-panel dl { display: grid; gap: 12px; margin: 0 0 18px; font-size: 13px; line-height: 20px; }
.export-panel dl > div { display: grid; grid-template-columns: 160px minmax(0, 1fr); gap: 4px 16px; }
.export-panel dt { color: var(--color-secondary); }
.export-panel dd { min-width: 0; margin: 0; overflow-wrap: anywhere; }
.export-panel > p { margin-top: 10px; font-size: 12px; }
.file-warnings { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--color-outline-variant); border-radius: 12px; background: var(--color-primary-fixed); }
.rebuild-confirmation { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 13px; line-height: 20px; }
.rebuild-confirmation input { flex: 0 0 auto; width: 17px; height: 17px; accent-color: var(--color-primary); }
.file-output-preview { width: 100%; min-height: 160px; max-height: 300px; margin-bottom: 16px; padding: 12px; border: 1px solid var(--color-outline-variant); border-radius: 10px; background: var(--color-background); font-size: 14px; line-height: 1.7; resize: vertical; }
.export-panel .output-format { margin: 0 0 14px; color: var(--color-on-surface); font-weight: 600; }
@media (max-width: 639px) { .selected-file, .export-panel { padding: 16px; } .file-actions { width: 100%; } .workflow-steps { gap: 8px; } .workflow-steps li { flex-direction: column; gap: 6px; text-align: center; font-size: 11px; } .export-panel dl > div { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 479px) { .scan-actions > button, .export-actions > button { width: 100%; } }
</style>
