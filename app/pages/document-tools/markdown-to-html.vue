<script setup lang="ts">
import { agentContractVersion, type AgentToolState } from '~/agent/contract'
import TransformToolLayout from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { ProcessingError } from '~/processing/errors'
import { convertMarkdownToHtml } from '~/processing/markdown-to-html/convert'
import { buildMarkdownDocument, buildMarkdownPreview } from '~/processing/markdown-to-html/document'
import { MARKDOWN_FILE_ACCEPT, MARKDOWN_MAX_BYTES, MARKDOWN_MAX_MIB, readMarkdownFile } from '~/processing/markdown-to-html/input'
import { pageCanonicalUrl } from '~/utils/locale-seo'
import { serializeStructuredData } from '~/utils/structured-data'

const { t, tp, locale, htmlLang, messages } = useI18n()
const { isAgentMode, mode } = useAgentMode()
const tool = computed(() => messages.value.tools['markdown-to-html'])
const category = useCategoryCopy('document-tools')
const content = computed(() => tool.value.content)
const ui = computed(() => messages.value.pages.markdownToHtml)
const route = useRoute()
const config = useRuntimeConfig()
const toast = useToast()
const editorId = useId()
const faqId = 'markdown-to-html-faq'

usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
useHead(() => ({
  script: isAgentMode.value ? [] : [{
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

const syntaxExamples = {
  headings: ['# A\n###### B', '<h1>A</h1>\n<h6>B</h6>'],
  paragraph: ['A', '<p>A</p>'],
  emphasis: ['**A** *B* ~~C~~', '<strong>A</strong>\n<em>B</em>\n<s>C</s>'],
  lists: ['1. A\n   - B', '<ol><li>A\n<ul><li>B</li></ul>\n</li></ol>'],
  quote: ['> A', '<blockquote><p>A</p></blockquote>'],
  code: ['`a`\n\n```\na\n```', '<code>a</code>\n<pre><code>a</code></pre>'],
  links: ['[A](/a)\n![B](b.png)', '<a href="/a" rel="noopener noreferrer">A</a>\n<img src="b.png" alt="B">'],
  rule: ['---', '<hr>'],
  table: ['| A |\n| --- |\n| B |', '<table>\n<thead><tr><th>A</th></tr></thead>\n<tbody><tr><td>B</td></tr></tbody>\n</table>'],
  tasks: ['- [x] A', '<ul><li><input type="checkbox" disabled="" checked=""> A</li></ul>'],
} as const

type FileError = 'type' | 'size' | 'count' | 'read'
type OutputError = 'size' | 'convert'
type ActionError = 'copy' | 'download'

const mounted = ref(false)
const inputRevision = ref(0)
const inputSource = ref<'file' | 'text'>()
const executionId = ref(0)
const executionRevision = ref<number>()
const cancelled = ref(false)
const markdown = ref(isAgentMode.value ? '' : ui.value.example)
const html = ref('')
const tab = ref('code')
const filename = ref('')
const reading = ref(false)
const updating = ref(true)
const fileError = ref<FileError>()
const outputError = ref<OutputError>()
const actionError = ref<ActionError>()
const editorField = useTemplateRef<HTMLTextAreaElement>('editorField')
// Normal mode retains its example and the previous draft on failed replacement.
// Only a successful conversion of this input is eligible for agent delivery.
const current = computed(() => inputRevision.value > 0 && executionRevision.value === inputRevision.value
  && !reading.value && !updating.value && !fileError.value && !outputError.value && !cancelled.value && Boolean(html.value))
const canExport = computed(() => Boolean(html.value) && !updating.value && !reading.value && (!isAgentMode.value || current.value))
const agentError = computed(() => fileError.value || outputError.value === 'size' ? 'invalid_input'
  : outputError.value ? 'processing_failed' : actionError.value === 'download' ? 'download_start_failed' : undefined)
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return 'reading'
  if (cancelled.value) return 'cancelled'
  if (agentError.value) return 'error'
  if (updating.value) return 'processing'
  return current.value ? 'completed' : 'idle'
})
const resultBinding = computed(() => agentState.value === 'completed' ? {
  'data-agent-input-revision': inputRevision.value,
  'data-agent-input-source': inputSource.value,
  'data-agent-execution-id': executionId.value,
  'data-agent-outcome': 'html',
} : {})
const tabs = computed(() => [
  { label: ui.value.code, value: 'code', icon: 'i-lucide-code-xml' },
  { label: t('common.preview'), value: 'preview', icon: 'i-lucide-eye' },
])
const documentOptions = computed(() => ({ lang: htmlLang.value, title: content.value.heading }))
const preview = computed(() => tab.value === 'preview' && html.value
  ? buildMarkdownPreview(html.value, { ...documentOptions.value, blockedImage: ui.value.blockedImage })
  : '')
const characters = computed(() => {
  const count = markdown.value.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ' ').length
  return tp('pages.markdownToHtml.characters', count, { formattedCount: new Intl.NumberFormat(locale.value).format(count) })
})
const maxSize = computed(() => new Intl.NumberFormat(locale.value).format(MARKDOWN_MAX_MIB))
const fileHint = computed(() => t('pages.markdownToHtml.fileHint', { size: maxSize.value }))
const outputMessage = computed(() => updating.value ? ui.value.updating
  : outputError.value ? errorMessage(outputError.value) : ui.value.empty)

let conversionTimer: ReturnType<typeof setTimeout> | undefined
let readGeneration = 0
let tabExit = false
let disposed = false
const downloadTimers = new Map<string, ReturnType<typeof setTimeout>>()

function errorMessage(error: FileError | OutputError | ActionError) {
  return t(`pages.markdownToHtml.errors.${error}`, { size: maxSize.value })
}

function stopReading() {
  readGeneration++
  reading.value = false
}

function invalidate(source: 'file' | 'text') {
  inputRevision.value++
  inputSource.value = source
  executionRevision.value = undefined
  cancelled.value = false
  if (isAgentMode.value) {
    clearTimeout(conversionTimer)
    updating.value = false
    html.value = ''
    outputError.value = undefined
  }
}

function updateInput(value: string, name = '') {
  if (!name) invalidate('text')
  stopReading()
  fileError.value = undefined
  actionError.value = undefined
  filename.value = name
  markdown.value = value
  // A reselected file may have identical text but still needs its own result.
  scheduleConversion(value)
}

const editor = computed({
  get: () => markdown.value,
  set: (value: string) => updateInput(value),
})

async function openFile(files: File[]) {
  const file = files[0]
  if (!file) return

  invalidate('file')
  const generation = ++readGeneration
  reading.value = true
  fileError.value = undefined
  actionError.value = undefined
  try {
    const source = await readMarkdownFile(file)
    if (generation === readGeneration) updateInput(source, file.name)
  }
  catch {
    if (generation === readGeneration) fileError.value = 'read'
  }
  finally {
    if (generation === readGeneration) reading.value = false
  }
}

function rejectFile({ code }: { code: 'type' | 'size' | 'count' }) {
  stopReading()
  invalidate('file')
  fileError.value = code
}

function changeEditor(value: string) {
  updateInput(value)
  editorField.value?.focus({ preventScroll: true })
}

function cancelRead() {
  stopReading()
  cancelled.value = true
  editorField.value?.focus({ preventScroll: true })
}

function handleEditorKeys(event: KeyboardEvent) {
  if (event.isComposing) return
  if (event.key === 'Escape') {
    tabExit = true
    return
  }
  const exit = tabExit
  tabExit = false
  if (event.key !== 'Tab' || exit || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return

  event.preventDefault()
  const field = event.currentTarget as HTMLTextAreaElement
  field.setRangeText('\t', field.selectionStart, field.selectionEnd, 'end')
  editor.value = field.value
}

function convert(source: string) {
  try {
    html.value = convertMarkdownToHtml(source)
  }
  catch (cause) {
    html.value = ''
    outputError.value = cause instanceof ProcessingError && cause.code === 'invalid-input' ? 'size' : 'convert'
  }
  finally {
    updating.value = false
  }
}

function scheduleConversion(source: string) {
  clearTimeout(conversionTimer)
  outputError.value = undefined
  if (!source) {
    html.value = ''
    updating.value = false
    return
  }
  updating.value = true
  executionRevision.value = inputRevision.value
  executionId.value++
  conversionTimer = setTimeout(() => convert(source), 180)
}

watch(() => ui.value.example, (example, previous) => {
  if (!isAgentMode.value && markdown.value === previous && !filename.value && !reading.value) updateInput(example)
})

async function copyHtml() {
  if (!canExport.value) return
  actionError.value = undefined
  try {
    await navigator.clipboard.writeText(html.value)
    if (disposed) return
    const close = { variant: 'link' as const, 'aria-label': t('common.close') }
    toast.add({ title: ui.value.copied, icon: 'i-lucide-circle-check', color: 'success', close })
  }
  catch {
    if (disposed) return
    tab.value = 'code'
    actionError.value = 'copy'
  }
}

function releaseDownload(url: string) {
  clearTimeout(downloadTimers.get(url))
  downloadTimers.delete(url)
  URL.revokeObjectURL(url)
}

function downloadHtml() {
  if (!canExport.value) return
  actionError.value = undefined
  let url: string | undefined
  try {
    const file = buildMarkdownDocument(html.value, documentOptions.value)
    const blobUrl = URL.createObjectURL(new Blob([file], { type: 'text/html;charset=utf-8' }))
    url = blobUrl
    const anchor = document.createElement('a')
    anchor.href = blobUrl
    anchor.download = 'markdown.html'
    document.body.append(anchor)
    try { anchor.click() }
    finally { anchor.remove() }
    downloadTimers.set(blobUrl, setTimeout(() => releaseDownload(blobUrl), 60_000))
  }
  catch {
    if (url) releaseDownload(url)
    actionError.value = 'download'
  }
}

onMounted(() => {
  if (isAgentMode.value) updating.value = false
  else convert(markdown.value)
  mounted.value = true
})
function dispose() {
  mounted.value = false
  disposed = true
  if (isAgentMode.value) {
    executionRevision.value = undefined
    inputSource.value = undefined
    markdown.value = ''
    html.value = ''
    filename.value = ''
  }
  stopReading()
  clearTimeout(conversionTimer)
  for (const url of downloadTimers.keys()) releaseDownload(url)
}
useAgentDocument(dispose)
onBeforeUnmount(dispose)
</script>

<template>
  <TransformToolPage
    class="markdown-tool"
    :title="content.heading" :description="tool.description" :category-name="category.name" category-path="/document-tools"
    data-agent-tool="markdown-to-html" :data-agent-mode="mode" :data-agent-version="agentContractVersion"
    :data-agent-state="agentState" :data-agent-error="agentError"
    :data-agent-input-revision="inputRevision" :data-agent-input-source="inputSource"
    :data-agent-execution-id="executionId" :data-agent-execution-revision="executionRevision"
    :data-agent-view="tab" v-bind="resultBinding"
  >
    <TransformToolLayout :input-label="ui.editor" :output-label="ui.output" :status="reading || updating ? 'processing' : html ? 'ready' : 'idle'" :animate-ready="false">
      <template #input>
        <FilePicker class="markdown-editor" :agent-ids="{ input: 'source-file', trigger: 'choose-file' }" :accept="MARKDOWN_FILE_ACCEPT" :max-file-size="MARKDOWN_MAX_BYTES" @select="openFile" @invalid="rejectFile">
          <template #trigger="{ choose, agentId }">
            <div class="markdown-editor-actions">
              <button type="button" class="tool-page-button tool-page-button-quiet markdown-open" :data-agent-id="agentId" @click="choose">
                <UIcon name="i-lucide-folder-open" aria-hidden="true" />{{ ui.openFile }}
              </button>
              <button type="button" class="tool-page-button tool-page-button-quiet" @click="changeEditor(ui.example)">
                {{ ui.loadExample }}
              </button>
              <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!markdown && !filename && !reading && !fileError" @click="changeEditor('')">
                {{ t('common.clear') }}
              </button>
            </div>
            <label class="sr-only" :for="editorId">{{ ui.editor }}</label>
            <span :id="`${editorId}-keys`" class="sr-only">{{ ui.keyboardHint }}</span>
            <textarea
              :id="editorId"
              ref="editorField"
              v-model="editor"
              data-agent-id="editor"
              class="markdown-source"
              :aria-describedby="`${editorId}-hint ${editorId}-keys`"
              :placeholder="ui.placeholder"
              spellcheck="false"
              autocapitalize="off"
              autocorrect="off"
              @keydown="handleEditorKeys"
              @blur="tabExit = false"
            />
          </template>
        </FilePicker>
      </template>

      <template #input-meta>
        <div class="markdown-editor-meta">
          <bdi v-if="filename" class="markdown-filename" :title="filename">{{ filename }}</bdi>
          <span class="markdown-characters">{{ characters }}</span>
        </div>
        <p :id="`${editorId}-hint`">{{ fileHint }}</p>
        <div v-if="reading" class="markdown-read-status">
          <p role="status">{{ ui.reading }}</p>
          <button type="button" class="tool-page-button tool-page-button-quiet" data-agent-id="cancel" @click="cancelRead">{{ t('common.cancel') }}</button>
        </div>
        <p v-if="fileError" class="markdown-error" role="alert">{{ errorMessage(fileError) }}</p>
      </template>

      <template #output>
        <UTabs
          v-model="tab"
          :items="tabs"
          variant="link"
          class="markdown-tabs"
          :ui="{ root: 'gap-0', list: 'markdown-tab-list', trigger: 'markdown-tab', content: 'markdown-tab-panel' }"
        >
          <template #content="{ item }">
            <pre v-if="item.value === 'code' && html" class="markdown-code" tabindex="0" dir="ltr"><code :data-agent-id="current ? 'result' : undefined" data-agent-field="html" v-bind="resultBinding">{{ html }}</code></pre>
            <iframe v-else-if="preview" class="markdown-preview" :srcdoc="preview" :title="ui.previewTitle" sandbox="" referrerpolicy="no-referrer" />
            <p v-else class="markdown-empty" :role="outputError ? 'alert' : 'status'">{{ outputMessage }}</p>
          </template>
        </UTabs>
      </template>

      <template #output-meta>
        <div class="markdown-output-actions">
          <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="!canExport" @click="copyHtml">
            <UIcon name="i-lucide-copy" aria-hidden="true" />{{ ui.copy }}
          </button>
          <button type="button" class="tool-page-button markdown-download" :data-agent-id="current ? 'download-html' : undefined" v-bind="resultBinding" :disabled="!canExport" @click="downloadHtml">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ ui.download }}
          </button>
        </div>
        <p v-if="updating && html" role="status">{{ ui.updating }}</p>
        <p v-if="actionError" class="markdown-error" role="alert">{{ errorMessage(actionError) }}</p>
        <p class="markdown-privacy-note">{{ ui.privacyNote }}</p>
      </template>
    </TransformToolLayout>

    <ToolsFacts v-if="!isAgentMode" id="markdown-to-html" :omit="['how']" />

    <section v-if="!isAgentMode" class="markdown-guide">
      <h2>{{ content.howTitle }}</h2>
      <ol class="markdown-steps">
        <li v-for="step in content.steps" :key="step">{{ step }}</li>
      </ol>
    </section>

    <section v-if="!isAgentMode" class="markdown-guide">
      <h2>{{ content.syntaxTitle }}</h2>
      <table class="markdown-syntax">
        <thead>
          <tr>
            <th scope="col">{{ content.syntaxHeaders.feature }}</th>
            <th scope="col">{{ content.syntaxHeaders.markdown }}</th>
            <th scope="col">{{ content.syntaxHeaders.html }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="([source, result], syntax) in syntaxExamples" :key="syntax">
            <th scope="row">{{ content.syntax[syntax] }}</th>
            <td><code>{{ source }}</code></td>
            <td><code>{{ result }}</code></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section v-if="!isAgentMode" :id="faqId" class="markdown-guide">
      <h2>{{ content.faqTitle }}</h2>
      <dl class="markdown-faq">
        <div v-for="item in content.faq" :key="item.question">
          <dt>{{ item.question }}</dt>
          <dd>{{ item.answer }}</dd>
        </div>
      </dl>
    </section>
    <ToolsGuide id="markdown-to-html" />
  </TransformToolPage>
</template>

<style scoped>
.markdown-tool {
  --markdown-paper: var(--color-surface-container-lowest);
  --markdown-inset: var(--color-surface-container-low);
  --markdown-line: var(--color-outline-variant);
  --markdown-ink: var(--color-on-surface);
  --markdown-body-font: ui-monospace, SFMono-Regular, Consolas, monospace;
  color: var(--markdown-ink);
}
.markdown-tool :deep(.transform-layout) { --transform-preview-background: var(--markdown-paper); }
.markdown-editor, .markdown-tabs { display: flex; flex-direction: column; height: 100%; min-height: 0; border-radius: inherit; }
.markdown-editor[data-state='drag-active'] { outline: 2px dashed var(--color-primary); outline-offset: -4px; background: var(--markdown-inset); }
.markdown-editor-actions, .markdown-tabs :deep(.markdown-tab-list) { min-height: 56px; padding: 5px 8px; border-bottom: 1px solid var(--markdown-line); }
.markdown-editor-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; }
.markdown-editor-actions .tool-page-button { padding-inline: 10px; }
.markdown-editor-actions .markdown-open { border-color: var(--markdown-line); margin-inline-end: auto; color: var(--markdown-ink); }
.markdown-tabs :deep(.markdown-tab-list) { display: flex; width: 100%; flex-wrap: wrap; gap: 4px; }
.markdown-tabs :deep(.markdown-tab) { min-height: 44px; min-width: 0; flex: 0 1 auto; text-wrap: wrap; }
.markdown-tabs :deep(.markdown-tab-panel) { flex: 1; min-width: 0; min-height: 0; border-radius: 0 0 19px 19px; overflow: hidden; }
.markdown-source, .markdown-code { margin: 0; width: 100%; min-width: 0; padding: 16px; border: 0; overflow: auto; overscroll-behavior: contain; color: var(--markdown-ink); background: transparent; font: 14px/1.65 var(--markdown-body-font); tab-size: 4; }
.markdown-source { flex: 1; min-height: 0; display: block; resize: none; border-radius: 0 0 19px 19px; }
.markdown-source::placeholder { color: var(--color-secondary); }
.markdown-code { height: 100%; white-space: pre-wrap; overflow-wrap: anywhere; }
.markdown-code code { font: inherit; }
.markdown-source:focus-visible, .markdown-code:focus-visible { outline-offset: -3px; }
.markdown-preview { display: block; width: 100%; height: 100%; border: 0; }
.markdown-empty { display: grid; align-content: center; height: 100%; padding: 20px; text-align: center; }
.markdown-empty[role='alert'], .markdown-tool .markdown-error { color: var(--color-error); }
.markdown-editor-meta { display: flex; align-items: baseline; justify-content: flex-end; gap: 12px; margin-bottom: 6px; color: var(--color-secondary); font-size: 12px; }
.markdown-filename { flex: 1; min-width: 0; display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; color: var(--markdown-ink); }
.markdown-characters { flex-shrink: 0; font-variant-numeric: tabular-nums; }
.markdown-editor-meta + p, .markdown-tool .markdown-privacy-note { font-size: 12px; overflow-wrap: anywhere; }
.markdown-read-status, .markdown-output-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.markdown-output-actions { justify-content: flex-end; margin-bottom: 8px; }
.markdown-output-actions .markdown-download { border-radius: 999px; color: var(--markdown-paper); background: var(--markdown-ink); }
.markdown-output-actions .markdown-download:hover:not(:disabled) { opacity: .85; }
.markdown-tool .markdown-error { margin-top: 6px; overflow-wrap: anywhere; }
.markdown-guide { margin-top: 28px; padding-top: 22px; border-top: 1px solid var(--markdown-line); overflow-wrap: anywhere; }
.markdown-steps { display: grid; gap: 8px; list-style: decimal; padding-inline-start: 1.5em; color: var(--color-secondary); }
.markdown-syntax { table-layout: fixed; }
.markdown-syntax :is(th, td) { padding: 9px 10px; vertical-align: top; border-color: var(--markdown-line); }
.markdown-syntax thead { background: var(--markdown-inset); }
.markdown-syntax th[scope='row'] { font-weight: 500; }
.markdown-syntax code { font: 12px/1.6 var(--markdown-body-font); white-space: pre-wrap; }
.markdown-faq { display: grid; gap: 16px; }
.markdown-faq dt { font-weight: 600; }
.markdown-faq dd { margin-top: 5px; color: var(--color-secondary); line-height: 1.65; }

@media (max-width: 767px) {
  .markdown-source, .markdown-code { font-size: 16px; padding: 12px; }
  .markdown-output-actions { justify-content: flex-start; }
  .markdown-syntax :is(th, td) { padding: 7px 5px; }
}

@media (prefers-color-scheme: dark) {
  :global(.tools-layout.tools-layout-tool:has(.markdown-tool)) { --color-background: #15151e; }
  .markdown-tool {
    color-scheme: dark;
    --color-on-surface: #eeedf6;
    --color-secondary: #bcbacb;
    --color-outline-variant: #444355;
    --color-error: #ffb4ab;
    --color-primary: #cbb9ff;
    --color-primary-container: #b79aff;
    --color-surface-container-lowest: #1d1d27;
    --color-surface-container-low: #272736;
    --ui-text: var(--color-on-surface);
    --ui-text-muted: var(--color-secondary);
    --ui-text-dimmed: var(--color-secondary);
    --ui-border: var(--color-outline-variant);
  }
}
</style>
