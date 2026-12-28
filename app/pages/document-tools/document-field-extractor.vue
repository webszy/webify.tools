<script setup lang="ts">
import ToolStory from '~/components/tools/ToolStory.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes } from '~/processing/image-compression/image'
import {
  documentAccept, isExcel, limits, type FieldConfig, type MatchDirection, type MatchMode, type SourceLocation,
} from '~/processing/document-field-extractor/types'
import { pageCanonicalUrl } from '~/utils/locale-seo'
import { serializeStructuredData } from '~/utils/structured-data'

definePageMeta({ layout: 'default' })

const { t, locale, htmlLang, messages } = useI18n()
const config = useRuntimeConfig()
const route = useRoute()
const tool = useLocalizedTool('document-field-extractor')
const category = useCategoryCopy('document-tools')
const content = computed(() => messages.value.tools['document-field-extractor'].content)
const ui = computed(() => messages.value.pages.fieldExtractor)
const faqId = 'document-field-extractor-faq'

usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
useHead(() => ({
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

const { file, info, results, choices, reviewed, json, stage, error, copied, select, reset, clearResults, extract, choose, copy, download } = useDocumentFieldExtractor()

interface Draft {
  id: number
  key: string
  label: string
  aliases: string
  mode: MatchMode
  scope: string
  direction: MatchDirection
  reference: string
  headerRow: number | string
  targetRow: number | string
}

let nextId = 0
function newField(): Draft {
  return { id: ++nextId, key: '', label: '', aliases: '', mode: 'exact', scope: '', direction: 'auto', reference: '', headerRow: 1, targetRow: '' }
}

const drafts = ref([newField()])
const excel = computed(() => info.value && isExcel(info.value.format))
const pdf = computed(() => info.value?.format === 'pdf')
const modeOptions = computed<MatchMode[]>(() => excel.value ? ['exact', 'contains', 'reference', 'header'] : ['exact', 'contains'])
const directionOptions = ['auto', 'right', 'below'] as const
const resultsFocus = useTemplateRef<HTMLElement>('resultsFocus')
const picker = useTemplateRef<HTMLElement>('picker')
const previewJson = computed(() => json.value?.slice(0, 24_000))
const fieldsChanged = ref(false)
watch(drafts, () => {
  if (results.value.length || stage.value === 'matching') fieldsChanged.value = true
  clearResults()
}, { deep: true, flush: 'sync' })
watch(file, () => { fieldsChanged.value = false }, { flush: 'sync' })

function location(source: SourceLocation): string {
  switch (source.kind) {
    case 'excel': return `${source.sheet}!${source.address}`
    case 'pdf': return t('pages.fieldExtractor.source.pdf', { page: source.page, block: source.block })
    case 'paragraph': return t('pages.fieldExtractor.source.paragraph', { paragraph: source.paragraph, line: source.line })
    case 'wordCell': return t('pages.fieldExtractor.source.wordCell', { table: source.table, row: source.row, column: source.column })
    case 'line': return t('pages.fieldExtractor.source.line', { line: source.line })
  }
}

async function open(files: File[]) {
  const selected = files[0]
  if (!selected) return
  await select(selected)
  if (!info.value || file.value !== selected) return
  for (const draft of drafts.value) {
    if (!excel.value && (draft.mode === 'reference' || draft.mode === 'header')) draft.mode = 'exact'
    draft.scope = ''
  }
}

async function clearFile(clearFields = false) {
  reset()
  if (clearFields) drafts.value = [newField()]
  await nextTick()
  picker.value?.querySelector('button')?.focus({ preventScroll: true })
}

function undoSelection(event: { code: 'type' | 'size' | 'count' }) {
  error.value = event.code === 'size' ? 'tooLarge' : event.code === 'count' ? 'oneFile' : 'unsupported'
}

async function submit() {
  fieldsChanged.value = false
  const fields: FieldConfig[] = drafts.value.map(draft => ({
    key: draft.key,
    label: draft.label,
    aliases: draft.aliases.split(/[,，、]/).map(alias => alias.trim()).filter(Boolean),
    mode: draft.mode,
    scope: !draft.scope ? { kind: 'document' } : pdf.value ? { kind: 'page', page: Number(draft.scope) } : { kind: 'sheet', sheet: draft.scope },
    direction: draft.direction,
    reference: draft.reference,
    headerRow: Number(draft.headerRow),
    targetRow: Number(draft.targetRow),
  }))
  await extract(fields)
  if (!results.value.length) return
  await nextTick()
  resultsFocus.value?.focus({ preventScroll: true })
}
</script>

<template>
  <TransformToolPage :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/document-tools">
    <div class="extractor-workspace">
      <div v-if="!file" ref="picker" class="extractor-entry" data-extractor-entry>
        <FilePicker :accept="documentAccept" :max-file-size="limits.bytes" :primary-text="ui.pick" :detail-text="ui.formats" @select="open" @invalid="undoSelection" />
      </div>

      <div v-else class="extractor-panel file-panel">
        <div class="extractor-filename">
          <strong dir="auto" :title="file.name">{{ file.name }}</strong>
          <p>{{ info?.format.toUpperCase() }}{{ info ? ' · ' : '' }}{{ formatImageBytes(file.size) }}</p>
        </div>
        <div class="extractor-actions">
          <button v-if="stage" type="button" class="tool-page-button tool-page-button-quiet" data-extractor-cancel @click="clearFile()">{{ t('common.cancel') }}</button>
          <button type="button" class="tool-page-button tool-page-button-quiet" data-extractor-replace @click="clearFile()">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replace') }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" data-extractor-reset @click="clearFile(true)">{{ t('common.clear') }}</button>
        </div>
      </div>

      <p v-if="stage" role="status" data-extractor-stage>{{ ui[stage] }}</p>
      <p v-else-if="fieldsChanged" role="status">{{ t('common.processAgain') }}</p>
      <p v-if="error" class="extractor-error" role="alert" data-extractor-error>{{ ui.error[error] }}</p>

      <template v-if="info">
        <details v-if="info.preview.length" class="extractor-panel extract-preview">
          <summary>{{ ui.preview }}</summary>
          <dl>
            <div v-for="(item, index) in info.preview" :key="index">
              <dt>{{ location(item.source) }}</dt>
              <dd dir="auto">{{ item.value }}</dd>
            </div>
          </dl>
        </details>

        <form class="extractor-panel field-form" novalidate @submit.prevent="submit">
          <header><h2>{{ ui.fields }}</h2><p>{{ ui.fieldHelp }}</p></header>
          <fieldset v-for="(draft, index) of drafts" :key="draft.id" :disabled="!!stage" class="extractor-field" data-extractor-field>
            <legend>{{ t('pages.fieldExtractor.fieldNumber', { number: index + 1 }) }}</legend>
            <label>{{ ui.fieldKey }}<input v-model="draft.key" data-field-key :maxlength="limits.fieldCharacters" autocomplete="off" spellcheck="false"></label>
            <label>{{ ui.fieldLabel }}<input v-model="draft.label" data-field-label :maxlength="limits.fieldCharacters" autocomplete="off"></label>
            <label v-if="draft.mode !== 'reference'">{{ ui.aliases }}<input v-model="draft.aliases" data-field-aliases :maxlength="limits.aliasesCharacters" autocomplete="off"></label>
            <label>{{ ui.matchMode }}
              <select v-model="draft.mode" data-field-mode>
                <option v-for="mode in modeOptions" :key="mode" :value="mode">{{ ui.mode[mode] }}</option>
              </select>
            </label>
            <label>{{ ui.scope }}
              <select v-model="draft.scope" data-field-scope>
                <option value="">{{ excel ? ui.allSheets : ui.document }}</option>
                <option v-for="page in info.pageCount" :key="page" :value="String(page)">{{ t('pages.fieldExtractor.page', { number: page }) }}</option>
                <option v-for="sheet in info.sheetNames" :key="sheet" :value="sheet">{{ sheet }}</option>
              </select>
            </label>
            <label v-if="excel && (draft.mode === 'exact' || draft.mode === 'contains')">{{ ui.matchDirection }}
              <select v-model="draft.direction" data-field-direction>
                <option v-for="direction in directionOptions" :key="direction" :value="direction">{{ ui.direction[direction] }}</option>
              </select>
            </label>
            <label v-if="excel && draft.mode === 'reference'">{{ ui.cellReference }}
              <input v-model="draft.reference" :maxlength="limits.fieldCharacters" data-field-reference placeholder="Sheet1!B3" autocomplete="off" spellcheck="false">
            </label>
            <template v-if="excel && draft.mode === 'header'">
              <label>{{ ui.headerRow }}<input v-model="draft.headerRow" type="number" min="1" inputmode="numeric" step="1" data-field-header-row></label>
              <label>{{ ui.targetRow }}<input v-model="draft.targetRow" type="number" min="2" inputmode="numeric" step="1" data-field-target-row></label>
            </template>
            <div v-if="drafts.length > 1" class="remove-field">
              <button type="button" class="tool-page-button tool-page-button-quiet" @click="drafts.splice(index, 1)">{{ ui.removeField }}</button>
            </div>
          </fieldset>
          <div class="extractor-actions">
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!!stage || drafts.length >= limits.fields" data-add-field @click="drafts.push(newField())"><UIcon name="i-lucide-plus" aria-hidden="true" />{{ ui.addField }}</button>
            <button type="submit" class="tool-page-button tool-page-button-primary" :disabled="!!stage" data-extractor-submit>{{ ui.extract }}</button>
          </div>
        </form>
      </template>

      <section v-if="results.length" ref="resultsFocus" class="extractor-panel result-panel" tabindex="-1" aria-labelledby="field-results-heading" data-extractor-results>
        <header><h2 id="field-results-heading">{{ ui.results }}</h2><p>{{ ui.resultsHelp }}</p></header>
        <ul class="extractor-results">
          <li v-for="(result, index) in reviewed" :key="result.key" class="extractor-result" :data-field-status="result.status">
            <div class="result-heading">
              <div><h3 dir="auto">{{ result.label }}</h3><code dir="auto">{{ result.key }}</code></div>
              <span class="result-status">{{ ui.status[result.status] }}</span>
            </div>
            <dl>
              <div><dt>{{ ui.value }}</dt><dd class="result-value" dir="auto">{{ result.value ?? ui.noValue }}</dd></div>
              <div><dt>{{ ui.location }}</dt><dd dir="auto">{{ result.source ? location(result.source) : ui.noValue }}</dd></div>
            </dl>
            <p v-if="result.issue" class="extractor-error">{{ ui.issue[result.issue] }}</p>
            <label v-if="results[index]?.status === 'ambiguous'" class="candidate-picker">
              {{ ui.candidates }}
              <select :aria-label="t('pages.fieldExtractor.chooseValue', { field: result.label })" :value="choices.get(index) ?? ''" data-candidate-select @change="choose(index, ($event.target as HTMLSelectElement).value)">
                <option value="">{{ ui.choose }}</option>
                <option v-for="(candidate, choice) in result.candidates" :key="choice" :value="choice">
                  {{ location(candidate.source) }} · {{ candidate.issue ? ui.issue[candidate.issue] : candidate.value?.slice(0, 160) }}
                </option>
              </select>
            </label>
          </li>
        </ul>
        <p v-if="!json" role="status">{{ ui.resolve }}</p>
        <details v-if="json" class="json-preview"><summary>{{ ui.jsonPreview }}</summary><pre>{{ previewJson }}</pre><p v-if="json.length > 24_000">{{ ui.truncated }}</p></details>
        <div class="extractor-actions export-actions">
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!json" data-extractor-copy @click="copy"><UIcon name="i-lucide-copy" aria-hidden="true" />{{ ui.copy }}</button>
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="!json" data-extractor-download @click="download"><UIcon name="i-lucide-download" aria-hidden="true" />{{ ui.download }}</button>
          <p v-if="copied" role="status">{{ ui.copied }}</p>
        </div>
      </section>
    </div>

    <ToolStory :story="tool.story" />
    <ToolsFacts id="document-field-extractor" :omit="['how']" />
    <section class="extractor-guide" aria-labelledby="field-how-heading">
      <h2 id="field-how-heading">{{ content.howTitle }}</h2>
      <ol><li v-for="(step, key) in content.steps" :key="key">{{ step }}</li></ol>
    </section>
    <section :id="faqId" class="extractor-guide" aria-labelledby="field-faq-heading">
      <h2 id="field-faq-heading">{{ content.faqTitle }}</h2>
      <details v-for="(item, key) in content.faq" :key="key"><summary>{{ item.question }}</summary><p>{{ item.answer }}</p></details>
    </section>
    <ToolsGuide id="document-field-extractor" :related-title="content.related" />
  </TransformToolPage>
</template>

<style scoped>
.extractor-workspace { display: grid; min-width: 0; gap: 16px; }
.extractor-entry { max-width: 960px; width: 100%; margin-inline: auto; }
.extractor-panel { min-width: 0; padding: 18px; border: 1px solid var(--color-outline-variant); border-radius: 16px; background: var(--color-surface-container-lowest); }
.file-panel { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.extractor-filename { flex: 1 1 180px; min-width: 0; }
.extractor-filename strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.extractor-actions { display: flex; min-width: 0; flex-wrap: wrap; align-items: center; gap: 8px; }
.extractor-workspace .extractor-error { color: var(--color-error); overflow-wrap: anywhere; }
h2 { margin: 0 0 6px; font-size: 18px; font-weight: 600; }
h3 { margin: 0; font-size: 15px; font-weight: 600; }
summary { padding-block: 8px; cursor: pointer; font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.extract-preview dl { margin-top: 8px; }
.field-form, .result-panel { display: grid; gap: 16px; }
.extractor-field { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); min-width: 0; gap: 12px; margin: 0; padding: 12px; border: 1px solid var(--color-outline-variant); border-radius: 12px; }
.extractor-field legend { padding-inline: 5px; font-size: 13px; font-weight: 600; }
.extractor-field label, .candidate-picker { display: grid; min-width: 0; align-content: start; gap: 5px; font-size: 13px; font-weight: 500; }
.extractor-field input, .extractor-field select, .candidate-picker select { width: 100%; min-width: 0; min-height: 44px; padding: 8px 10px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: var(--color-surface-container-lowest); color: var(--color-on-surface); text-overflow: ellipsis; font: inherit; }
.remove-field { align-self: end; }
.extractor-results { display: grid; gap: 10px; list-style: none; padding: 0; margin: 0; }
.extractor-result { display: grid; min-width: 0; gap: 8px; padding: 12px; border-radius: 12px; background: var(--color-surface-container-low); }
.result-heading { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 8px; overflow-wrap: anywhere; }
.result-heading code { color: var(--color-secondary); font-size: 12px; }
.result-status { padding: 4px 8px; border-radius: 7px; background: var(--color-surface-container-lowest); font-size: 12px; font-weight: 600; }
[data-field-status="matched"] .result-status { color: #245846; background: #e2f4e9; }
[data-field-status="ambiguous"] .result-status { color: #71490d; background: #fff0d8; }
[data-field-status="error"] .result-status { color: var(--color-error); }
dl { display: grid; gap: 6px; margin: 0; font-size: 13px; }
dl div { display: grid; grid-template-columns: minmax(100px, 25%) minmax(0, 1fr); gap: 8px; overflow-wrap: anywhere; }
dt { color: var(--color-secondary); }
dd { min-width: 0; margin: 0; }
.result-value { max-height: 220px; overflow: auto; white-space: pre-wrap; }
.json-preview { min-width: 0; }
.json-preview pre { padding: 12px; border-radius: 10px; background: var(--color-surface-container-low); font-size: 13px; max-height: 300px; overflow: auto; }
.export-actions { justify-content: flex-end; }
.extractor-guide { margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--color-outline-variant); overflow-wrap: anywhere; }
.extractor-guide li { margin: 6px 0; font-size: 14px; color: var(--color-secondary); }
.extractor-guide ol { padding-inline-start: 20px; }
.extractor-guide details { padding-block: 4px; border-bottom: 1px solid var(--color-outline-variant); }
.extractor-guide details p { padding-bottom: 10px; }
@media (max-width: 767px) {
  .extractor-field { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 470px) {
  .extractor-panel { padding: 12px; }
  .extractor-field, dl div { grid-template-columns: minmax(0, 1fr); }
  dl div { gap: 2px; }
  .extractor-actions > button { flex: 1 1 auto; }
}
</style>
