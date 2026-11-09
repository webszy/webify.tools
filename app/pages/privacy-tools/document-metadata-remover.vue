<script setup lang="ts">
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import PropertyList from '~/components/document-metadata/PropertyList.vue'
import { documentAccept, METADATA_LIMITS } from '~/processing/document-metadata/types'
import { formatImageBytes } from '~/processing/image-compression/image'
import { serializeStructuredData } from '~/utils/structured-data'
import { isIndexablePublicPath } from '~/utils/public-paths'
import { pageCanonicalUrl } from '~/utils/locale-seo'

definePageMeta({ layout: 'default' })
const { t, htmlLang, messages, localePath, locale } = useI18n()
const config = useRuntimeConfig()
const route = useRoute()
const tool = useLocalizedTool('document-metadata-remover')
const category = useCategoryCopy('privacy-tools')
const content = computed(() => messages.value.tools['document-metadata-remover'].content)
const indexable = isIndexablePublicPath('/privacy-tools/document-metadata-remover')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
  robots: () => indexable ? 'index, follow' : 'noindex',
})
useHead(() => ({
  script: [{
    key: 'document-metadata-faq',
    type: 'application/ld+json',
    textContent: serializeStructuredData({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      '@id': `${pageCanonicalUrl(config.public.siteUrl, locale.value, route.path, Boolean(route.meta.localeRoute))}#faq`,
      inLanguage: htmlLang.value,
      mainEntity: Object.values(content.value.faq).map(item => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } })),
    }),
  }],
}))

const { file, inspection, result, processing, stage, errorKey, outputName, select, rejectSelection, reset, cancel, download, inspect, remove } = useDocumentMetadata()
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const fileCard = useTemplateRef<HTMLElement>('fileCard')
const outputCard = useTemplateRef<HTMLElement>('outputCard')
const pickerVersion = ref(0)
const removableCount = computed(() => inspection.value?.metadata.filter(entry => entry.removable).length ?? 0)
const warnings = computed(() => result.value?.warnings ?? inspection.value?.warnings ?? [])
const { localizedTools } = useLocalizedTools()
const related = computed(() => localizedTools.value.filter(item => ['remove-metadata', 'sensitive-file-redactor', 'sensitive-text-redactor', 'document-viewer'].includes(item.id)))
const id = useId()

async function selectFile(files: File[]) {
  if (files.length !== 1 || !files[0]) { rejectSelection('oneFile'); return }
  const pending = select(files[0])
  await nextTick()
  fileCard.value?.focus({ preventScroll: true })
  await pending
}

async function replaceFile() {
  reset()
  pickerVersion.value++
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
}

watch(result, async (value) => {
  if (!value) return
  await nextTick()
  outputCard.value?.focus({ preventScroll: true })
})
</script>

<template>
  <TransformToolPage :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/privacy-tools">
    <div class="metadata-workspace" data-metadata-workspace>
      <p v-if="!indexable" class="metadata-validation" role="status" data-metadata-validation>{{ t('pages.documentMetadata.validationPending') }}</p>
      <div v-if="!file" ref="pickerArea" class="metadata-entry" data-metadata-entry>
        <FilePicker :key="pickerVersion" :accept="documentAccept" :max-file-size="METADATA_LIMITS.fileBytes" :primary-text="t('pages.documentMetadata.drop')" :detail-text="t('pages.documentMetadata.formats')" :trust-text="t('pages.documentMetadata.local')" @select="selectFile" @invalid="selection => rejectSelection(selection.code === 'size' ? 'tooLarge' : selection.code === 'count' ? 'oneFile' : 'unsupported')" />
      </div>

      <section v-if="file" ref="fileCard" tabindex="-1" class="metadata-panel file-card" :aria-labelledby="`${id}-file`" data-metadata-file>
        <div class="file-heading">
          <div class="file-icon"><UIcon name="i-lucide-file-lock-2" aria-hidden="true" /></div>
          <div class="file-information">
            <h2 :id="`${id}-file`" dir="auto">{{ file.name }}</h2>
            <p>{{ inspection ? inspection.format.toUpperCase() : file.name.split('.').pop()?.toUpperCase() }} · {{ formatImageBytes(file.size) }}</p>
          </div>
          <button type="button" class="tool-page-button tool-page-button-quiet" data-metadata-replace @click="replaceFile"><UIcon name="i-lucide-refresh-cw" aria-hidden="true" />{{ t('common.replace') }}</button>
        </div>
        <div v-if="inspection" class="metadata-count">
          <span>{{ t('pages.documentMetadata.detected') }}</span>
          <strong data-metadata-count>{{ inspection.metadata.length.toLocaleString(htmlLang) }}</strong>
        </div>
      </section>

      <div v-if="processing" class="metadata-processing" role="status" aria-live="polite" data-metadata-processing>
        <UIcon name="i-lucide-loader-circle" class="metadata-spinner" aria-hidden="true" />
        <span>{{ t(`pages.documentMetadata.${stage}`) }}</span>
        <button type="button" class="tool-page-button tool-page-button-quiet" data-metadata-cancel @click="cancel">{{ t('common.cancel') }}</button>
      </div>
      <div v-if="errorKey" class="metadata-error" role="alert" data-metadata-error>
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />
        <p>{{ t(`pages.documentMetadata.errors.${errorKey}`) }}</p>
        <button v-if="file && !processing" type="button" class="tool-page-button tool-page-button-quiet" data-metadata-retry @click="inspection ? remove() : inspect()">{{ t('common.tryAgain') }}</button>
      </div>

      <section v-if="inspection" class="metadata-panel" :aria-labelledby="`${id}-before`" data-metadata-inspection>
        <div class="panel-heading">
          <div><span class="eyebrow">{{ t('pages.documentMetadata.before') }}</span><h2 :id="`${id}-before`">{{ t('pages.documentMetadata.inspection') }}</h2></div>
          <span class="count-badge">{{ inspection.metadata.length.toLocaleString(htmlLang) }}</span>
        </div>
        <PropertyList v-if="inspection.metadata.length" :entries="inspection.metadata" />
        <p v-if="!removableCount" class="empty-message" role="status">{{ t('pages.documentMetadata.noMetadata') }}</p>
        <div class="panel-actions">
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="!removableCount || processing" data-metadata-remove @click="remove"><UIcon name="i-lucide-eraser" aria-hidden="true" />{{ t('pages.documentMetadata.remove') }}</button>
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="processing" @click="replaceFile">{{ t('pages.documentMetadata.reset') }}</button>
        </div>
      </section>

      <section v-if="result" ref="outputCard" tabindex="-1" class="metadata-panel output-card" :aria-labelledby="`${id}-after`" data-metadata-result :data-verification="result.status">
        <div class="panel-heading">
          <div><span class="eyebrow">{{ t('pages.documentMetadata.after') }}</span><h2 :id="`${id}-after`">{{ t('pages.documentMetadata.verification') }}</h2></div>
          <span class="verification-badge" :class="{ partial: !result.verified }" role="status"><UIcon :name="result.verified ? 'i-lucide-shield-check' : 'i-lucide-circle-alert'" aria-hidden="true" />{{ t(`pages.documentMetadata.${result.status}`) }}</span>
        </div>
        <p class="verification-note">{{ t(`pages.documentMetadata.${result.verified ? 'verifiedNote' : 'partialNote'}`) }}</p>
        <h3 class="result-subheading">{{ t('pages.documentMetadata.cleared') }} <span data-metadata-removed-count>{{ result.removedFields.length.toLocaleString(htmlLang) }}</span></h3>
        <PropertyList v-if="result.removedFields.length" :entries="result.removedFields" removed />
        <h3 class="result-subheading">{{ t('pages.documentMetadata.remaining') }} <span>{{ result.remainingFields.length.toLocaleString(htmlLang) }}</span></h3>
        <PropertyList v-if="result.remainingFields.length" :entries="result.remainingFields" />
        <p v-else class="empty-message">{{ t('pages.documentMetadata.noRemaining') }}</p>
        <div class="download-bar">
          <div class="download-name"><strong dir="auto">{{ outputName }}</strong><span>{{ formatImageBytes(result.bytes.length) }}</span></div>
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="!result.verified || processing" data-metadata-download @click="download"><UIcon name="i-lucide-download" aria-hidden="true" />{{ t('pages.documentMetadata.download') }}</button>
        </div>
      </section>

      <aside class="privacy-note" :aria-labelledby="`${id}-privacy`">
        <UIcon name="i-lucide-lock-keyhole" aria-hidden="true" />
        <div>
          <h2 :id="`${id}-privacy`">{{ t('pages.documentMetadata.local') }}</h2>
          <p>{{ t('pages.documentMetadata.privacy') }}</p>
          <p>{{ t('pages.documentMetadata.limits') }}</p>
          <details><summary>{{ t('toolFacts.limitations') }}</summary><p>{{ tool.facts.limitations }}</p></details>
          <ul v-if="warnings.length" data-metadata-warnings><li v-for="warning in warnings.filter(value => value !== 'scope')" :key="warning">{{ t(`pages.documentMetadata.warnings.${warning}`) }}</li></ul>
        </div>
      </aside>
    </div>

    <ToolsFacts id="document-metadata-remover" />
    <section class="metadata-content" :aria-labelledby="`${id}-how`"><h2 :id="`${id}-how`">{{ content.howTitle }}</h2><ol><li v-for="(step, key) in content.steps" :key="key">{{ step }}</li></ol></section>
    <section class="metadata-content" :aria-labelledby="`${id}-faq`"><h2 :id="`${id}-faq`">{{ content.faqTitle }}</h2><details v-for="(item, key) in content.faq" :key="key"><summary>{{ item.question }}</summary><p>{{ item.answer }}</p></details></section>
    <section class="metadata-content" :aria-labelledby="`${id}-related`"><h2 :id="`${id}-related`">{{ content.related }}</h2><div class="related-tools"><NuxtLink v-for="item in related" :key="item.id" :to="localePath(item.url)"><UIcon :name="item.icon || 'i-lucide-file'" aria-hidden="true" /><span>{{ item.name }}</span><UIcon name="i-lucide-arrow-up-right" aria-hidden="true" /></NuxtLink></div></section>
  </TransformToolPage>
</template>

<style scoped>
.metadata-workspace { display: grid; gap: 20px; min-width: 0; }
.metadata-validation { padding: 12px 16px; border-radius: 12px; background: var(--color-surface-container-low); color: var(--color-secondary); font-size: 13px; }
.metadata-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.metadata-panel { min-width: 0; border: 1px solid var(--color-outline-variant); border-radius: 18px; background: var(--color-surface-container-lowest); overflow: hidden; }
.metadata-panel:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 3px; }
.file-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 14px; padding: 20px; }
.file-icon { display: grid; place-items: center; width: 46px; height: 52px; border-radius: 12px; background: var(--color-surface-container-low); color: var(--color-primary); }
.file-icon .iconify { width: 24px; height: 24px; }
.file-information { flex: 1; min-width: 100px; }
.file-information h2 { margin: 0 0 4px; font-size: 15px; line-height: 1.5; font-weight: 600; overflow-wrap: anywhere; }
.metadata-count { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 20px; border-top: 1px solid var(--color-outline-variant); color: var(--color-secondary); font-size: 12px; }
.metadata-count strong { color: var(--color-on-surface); font-size: 18px; }
.panel-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; padding: 20px; border-bottom: 1px solid var(--color-outline-variant); }
.eyebrow { display: block; margin-bottom: 5px; font-size: 10px; letter-spacing: .08em; text-transform: uppercase; color: var(--color-secondary); }
.panel-heading h2 { margin: 0; font-size: 17px; line-height: 1.4; font-weight: 600; }
.count-badge { padding: 5px 10px; border-radius: 8px; background: var(--color-surface-container-low); font-size: 13px; font-variant-numeric: tabular-nums; }
.panel-actions, .download-bar { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 16px 20px; border-top: 1px solid var(--color-outline-variant); }
.metadata-processing { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 4px 8px; color: var(--color-secondary); font-size: 13px; }
.metadata-processing > span { flex: 1; min-width: 120px; }
.metadata-spinner { animation: metadata-spin 1.2s linear infinite; }
.metadata-error { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 18px; border: 1px solid color-mix(in srgb, var(--color-error) 25%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--color-error) 4%, white); color: var(--color-error); }
.metadata-error p { flex: 1; min-width: 150px; color: inherit; overflow-wrap: anywhere; }
.verification-badge { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 8px; background: #eaf4ee; color: #276447; font-size: 12px; }
.verification-badge.partial { background: #fff5df; color: #8b5d0d; }
.verification-note { padding: 16px 20px 4px; }
.result-subheading { display: flex; justify-content: space-between; gap: 12px; margin: 0; padding: 16px 20px; font-size: 13px; font-weight: 600; background: var(--color-surface-container-low); }
.result-subheading span { color: var(--color-secondary); font-variant-numeric: tabular-nums; }
.empty-message { padding: 18px 20px; }
.download-bar { justify-content: space-between; background: var(--color-surface-container-low); }
.download-name { display: grid; flex: 1; min-width: 130px; gap: 4px; overflow-wrap: anywhere; }
.download-name strong { font-size: 13px; font-weight: 500; }
.download-name > span { font-size: 12px; color: var(--color-secondary); }
.privacy-note { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px; border-radius: 14px; background: var(--color-surface-container-low); }
.privacy-note > .iconify { flex-shrink: 0; width: 18px; height: 18px; margin-top: 2px; color: var(--color-secondary); }
.privacy-note > div { min-width: 0; }
.privacy-note h2 { margin: 0 0 7px; font-size: 13px; font-weight: 600; }
.privacy-note p + p { margin-top: 6px; font-size: 12px; }
.privacy-note ul { margin: 10px 0 0; padding-left: 18px; color: var(--color-secondary); font-size: 12px; line-height: 1.7; overflow-wrap: anywhere; }
.metadata-content { margin-top: 32px; padding-top: 24px; border-top: 1px solid var(--color-outline-variant); overflow-wrap: anywhere; }
.metadata-content h2 { margin: 0 0 16px; font-size: 18px; font-weight: 600; }
.metadata-content ol { margin: 0; padding-left: 22px; color: var(--color-secondary); font-size: 13px; line-height: 1.8; }
.metadata-content li + li { margin-top: 10px; }
.metadata-content details + details { border-top: 1px solid var(--color-outline-variant); }
.metadata-content summary { min-height: 48px; padding: 15px 0; cursor: pointer; color: var(--color-on-surface); font-size: 14px; font-weight: 500; }
.metadata-content details p { padding-bottom: 18px; }
.related-tools { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.related-tools a { display: flex; align-items: center; gap: 10px; min-height: 54px; padding: 14px; border: 1px solid var(--color-outline-variant); border-radius: 12px; font-size: 13px; }
.related-tools a > span { flex: 1; }
.related-tools .iconify { flex-shrink: 0; color: var(--color-secondary); }
.related-tools a:hover { border-color: var(--color-primary); }
@keyframes metadata-spin { to { transform: rotate(360deg); } }
@media (max-width: 479px) {
  .file-heading, .panel-heading { padding: 16px; }
  .file-heading > button { width: 100%; }
  .panel-actions, .download-bar { align-items: stretch; flex-direction: column; padding: 14px; }
  .panel-actions > button, .download-bar > button { width: 100%; }
  .privacy-note { padding: 16px; }
  .related-tools { grid-template-columns: minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) { .metadata-spinner { animation: none; } }
</style>
