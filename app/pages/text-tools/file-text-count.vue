<script setup lang="ts">
import { agentContractVersion, type AgentErrorCode, type AgentToolState } from '~/agent/contract'
import {
  FILE_TEXT_METRIC_KEYS,
  fileTextCountCopy,
  type FileTextMetricKey,
} from '~/data/file-text-count-content'
import { readingTimeLabel } from '~/data/word-counter-content'
import { formatBinaryBytes } from '~/processing/image-compression/image'
import { analyzeFileText, FILE_TEXT_MAX_BYTES, type FileTextPhase } from '~/processing/file-text/extract'
import { FILE_TEXT_ACCEPT } from '~/processing/file-text/detect'
import {
  DOC_NO_TEXT_MESSAGE,
  DOC_PASSWORD_MESSAGE,
  DOC_UNREADABLE_MESSAGE,
  DOCX_NO_TEXT_MESSAGE,
  DOCX_PASSWORD_MESSAGE,
  DOCX_UNREADABLE_MESSAGE,
  EMPTY_FILE_MESSAGE,
  FILE_READ_FAILED_MESSAGE,
  FILE_TOO_LARGE_MESSAGE,
  PDF_NO_TEXT_MESSAGE,
  PDF_PASSWORD_MESSAGE,
  PDF_UNREADABLE_MESSAGE,
  UNSUPPORTED_FILE_MESSAGE,
} from '~/processing/file-text/messages'
import type { FileTextResult } from '~/processing/file-text/types'

definePageMeta({ layout: 'default' })

const { t, locale, htmlLang, localePath } = useI18n()
const tool = useLocalizedTool('file-text-count')
const category = useCategoryCopy('text-tools')
const userMessage = useUserMessage()
const { mode, isAgentMode } = useAgentMode()

usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) {
  useToolStats()
  useBreadcrumbStructuredData(() => [
    { name: t('common.home'), path: localePath('/') },
    { name: category.value.name, path: localePath('/text-tools') },
    { name: tool.value.name, path: localePath('/text-tools/file-text-count') },
  ])
}

const content = computed(() => fileTextCountCopy(locale.value))

const file = shallowRef<File | null>(null)
const result = shallowRef<Omit<FileTextResult, 'text'> | null>(null)
const mounted = ref(false)
const inputRevision = ref(0)
const executionId = ref(0)
const executionRevision = ref<number>()
const reason = ref<'empty' | 'no_text' | 'unreadable' | 'encrypted' | 'too_large' | 'unsupported' | 'read_failed' | 'invalid_input'>()
const reading = ref(false)
const statusVisible = ref(false)
const phase = ref<FileTextPhase>('reading')
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const statsHeadingId = useId()
let controller: AbortController | undefined
let generation = 0
let statusTimer: ReturnType<typeof setTimeout> | undefined

// Expose only a bounded reason, never an exception, source name or extracted text.
function failureReason(message: string): typeof reason.value {
  if (message === EMPTY_FILE_MESSAGE) return 'empty'
  if ([PDF_NO_TEXT_MESSAGE, DOC_NO_TEXT_MESSAGE, DOCX_NO_TEXT_MESSAGE].includes(message)) return 'no_text'
  if ([PDF_PASSWORD_MESSAGE, DOC_PASSWORD_MESSAGE, DOCX_PASSWORD_MESSAGE].includes(message)) return 'encrypted'
  if ([PDF_UNREADABLE_MESSAGE, DOC_UNREADABLE_MESSAGE, DOCX_UNREADABLE_MESSAGE].includes(message)) return 'unreadable'
  if (message === FILE_TOO_LARGE_MESSAGE) return 'too_large'
  if (message === UNSUPPORTED_FILE_MESSAGE) return 'unsupported'
  if (message === FILE_READ_FAILED_MESSAGE) return 'read_failed'
  return 'invalid_input'
}

const agentError = computed<AgentErrorCode | undefined>(() => {
  if (!reason.value) return undefined
  if (reason.value === 'unsupported' || reason.value === 'encrypted') return 'unsupported_format'
  return reason.value === 'read_failed' ? 'input_read_failed' : 'invalid_input'
})
const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (reading.value) return phase.value === 'reading' ? 'reading' : 'processing'
  if (agentError.value) return 'error'
  return result.value && inputRevision.value === executionRevision.value ? 'completed' : 'idle'
})
const resultBinding = computed(() => agentState.value === 'completed' ? {
  'data-agent-input-revision': inputRevision.value,
  'data-agent-execution-id': executionId.value,
  'data-agent-outcome': 'stats',
} : {})

/** Real extraction phases, so the status line never invents progress. */
const statusText = computed(() => {
  if (phase.value === 'extracting') return content.value.extracting
  if (phase.value === 'counting') return content.value.counting
  return content.value.reading
})

const numberFormat = computed(() => new Intl.NumberFormat(htmlLang.value))
function formatNumber(value: number) {
  return numberFormat.value.format(value)
}

const formatLabel = computed(() => file.value ? result.value?.format.toUpperCase() ?? '' : '')
const fileMeta = computed(() => {
  if (!file.value || !result.value) return ''
  const parts = [formatLabel.value, formatBinaryBytes(file.value.size)]
  if (result.value.pageCount != null) parts.push(`${formatNumber(result.value.pageCount)} ${content.value.pagesLabel.toLowerCase()}`)
  return parts.join(' · ')
})
const readingTime = computed(() => result.value ? readingTimeLabel(content.value, result.value.stats.readingSeconds) : '0')
const metricCards = computed(() => result.value
  ? FILE_TEXT_METRIC_KEYS.map((key: FileTextMetricKey) => ({
      key,
      ...content.value.metrics[key],
      raw: result.value!.stats[key],
      value: formatNumber(result.value!.stats[key]),
    }))
  : [])


function clearStatusTimer() {
  clearTimeout(statusTimer)
  statusTimer = undefined
}

function reset() {
  generation += 1
  inputRevision.value++
  executionRevision.value = undefined
  reason.value = undefined
  controller?.abort()
  controller = undefined
  clearStatusTimer()
  file.value = null
  result.value = null
  reading.value = false
  statusVisible.value = false
  phase.value = 'reading'
  error.value = ''
}

async function replaceFile() {
  reset()
  await nextTick()
  pickerArea.value?.querySelector('button')?.focus({ preventScroll: true })
}

async function selectFile(files: File[]) {
  const selected = files[0]
  if (!selected) return
  reset()
  const token = generation
  executionRevision.value = inputRevision.value
  executionId.value++
  const current = new AbortController()
  controller = current
  file.value = selected
  reading.value = true
  phase.value = 'reading'
  // Only surface the status if reading actually takes a moment.
  statusTimer = setTimeout(() => { if (token === generation) statusVisible.value = true }, 200)

  try {
    const analyzed = await analyzeFileText(selected, {
      signal: current.signal,
      onPhase: (next) => { if (token === generation) phase.value = next },
    })
    // A replaced file's late result must not overwrite the current selection.
    if (token !== generation || current.signal.aborted) return
    const { format, stats, pageCount } = analyzed
    result.value = { format, stats, pageCount }
  }
  catch (cause) {
    if (token !== generation || current.signal.aborted) return
    error.value = cause instanceof Error ? cause.message : ''
    reason.value = failureReason(error.value)
    file.value = null
    result.value = null
  }
  finally {
    if (token === generation) {
      clearStatusTimer()
      statusVisible.value = false
      reading.value = false
      controller = undefined
    }
  }
}

function invalidSelection(selection: { code: 'type' | 'size' | 'count' }) {
  reset()
  reason.value = selection.code === 'type' ? 'unsupported' : selection.code === 'size' ? 'too_large' : 'invalid_input'
  // The picker already reports the "too many files" case inline.
  if (selection.code === 'count') return
  error.value = selection.code === 'size' ? FILE_TOO_LARGE_MESSAGE : UNSUPPORTED_FILE_MESSAGE
}

onMounted(() => { mounted.value = true })
useAgentDocument(reset)
onBeforeUnmount(reset)
</script>

<template>
  <div
    class="ftc-tool" data-agent-tool="file-text-count"
    :data-agent-version="agentContractVersion" :data-agent-mode="mode"
    :data-agent-state="agentState" :data-agent-phase="reading ? phase : undefined"
    :data-agent-error="agentError" :data-agent-reason="reason"
    :data-agent-input-revision="inputRevision" :data-agent-input-format="result?.format"
    :data-agent-execution-id="executionId" :data-agent-execution-revision="executionRevision"
    v-bind="resultBinding"
  >
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="ftc-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/text-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>

    <header class="ftc-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <div v-if="!file" ref="pickerArea" class="ftc-entry">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        :accept="FILE_TEXT_ACCEPT"
        :primary-text="content.drop"
        :max-file-size="FILE_TEXT_MAX_BYTES"
        :multiple="false"
        :local-only="true"
        @select="selectFile"
        @invalid="invalidSelection"
      />
      <p class="ftc-formats">{{ content.formats }}</p>
      <p v-if="error" class="ftc-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}
      </p>
    </div>

    <section v-else class="ftc-workspace" :aria-busy="reading" :aria-label="content.workspaceTitle">
      <div class="ftc-file-card">
        <span class="ftc-file-icon" aria-hidden="true"><UIcon name="i-lucide-file-type-2" /></span>
        <div class="ftc-file-main">
          <h2 class="ftc-filename" :title="file.name">{{ file.name }}</h2>
          <p v-if="fileMeta" class="ftc-file-meta">{{ fileMeta }}</p>
          <p v-else class="ftc-file-meta ftc-file-meta-quiet">{{ formatBinaryBytes(file.size) }}</p>
        </div>
        <div class="ftc-file-actions">
          <button type="button" class="ftc-action" data-agent-id="replace" @click="replaceFile">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ content.replace }}
          </button>
          <button type="button" class="ftc-action" data-agent-id="reset" @click="reset">
            <UIcon name="i-lucide-eraser" aria-hidden="true" />{{ content.reset }}
          </button>
        </div>
      </div>

      <p v-if="statusVisible" class="ftc-status" role="status">{{ statusText }}</p>
      <p v-if="error" class="ftc-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}
      </p>

      <aside v-if="result" data-agent-id="result" v-bind="resultBinding" class="ftc-stats" :aria-labelledby="statsHeadingId">
        <h2 :id="statsHeadingId" class="ftc-stats-title">{{ content.statsTitle }}</h2>

        <div class="ftc-primary">
          <p class="ftc-primary-label">{{ content.totalLabel }}</p>
          <p class="ftc-primary-value" data-agent-field="totalWords" :data-agent-value="result.stats.totalWords">{{ formatNumber(result.stats.totalWords) }}</p>
          <p class="ftc-primary-hint" data-agent-field="numericTokens" :data-agent-value="result.stats.numericTokens">{{ content.totalHint }}</p>
        </div>

        <div class="ftc-highlights">
          <div class="ftc-tile">
            <p class="ftc-tile-label">{{ content.charactersLabel }}</p>
            <p class="ftc-tile-value" data-agent-field="characters" :data-agent-value="result.stats.characters">{{ formatNumber(result.stats.characters) }}</p>
          </div>
          <div class="ftc-tile">
            <p class="ftc-tile-label">{{ content.readingTimeLabel }}</p>
            <p class="ftc-tile-value ftc-tile-time" data-agent-field="readingSeconds" :data-agent-value="result.stats.readingSeconds">{{ readingTime }}</p>
          </div>
          <div v-if="result.pageCount != null" class="ftc-tile">
            <p class="ftc-tile-label">{{ content.pagesLabel }}</p>
            <p class="ftc-tile-value" data-agent-field="pageCount" :data-agent-value="result.pageCount">{{ formatNumber(result.pageCount) }}</p>
          </div>
        </div>

        <dl class="ftc-grid">
          <div v-for="metric in metricCards" :key="metric.key" class="ftc-card">
            <dt class="ftc-card-label">{{ metric.label }}</dt>
            <dd class="ftc-card-value" :data-agent-field="metric.key" :data-agent-value="metric.raw">{{ metric.value }}</dd>
            <p class="ftc-card-hint">{{ metric.hint }}</p>
          </div>
        </dl>

        <p class="ftc-note">{{ content.totalNote }}</p>
        <p class="ftc-note ftc-note-quiet">{{ content.readingTimeNote }}</p>
        <p class="ftc-note ftc-note-quiet">{{ content.privacyNote }}</p>
      </aside>
    </section>

    <section v-if="!isAgentMode" class="ftc-section">
      <h2>{{ content.howToTitle }}</h2>
      <ol class="ftc-steps">
        <li v-for="step in content.howToSteps" :key="step">{{ step }}</li>
      </ol>
    </section>

    <section v-if="!isAgentMode" class="ftc-section">
      <h2>{{ content.howItWorksTitle }}</h2>
      <p v-for="paragraph in content.howItWorksParagraphs" :key="paragraph" class="ftc-paragraph">{{ paragraph }}</p>
    </section>

    <section v-if="!isAgentMode" class="ftc-section">
      <h2>{{ content.faqTitle }}</h2>
      <dl class="ftc-faq">
        <div v-for="item in content.faqItems" :key="item.question">
          <dt>{{ item.question }}</dt>
          <dd>{{ item.answer }}</dd>
        </div>
      </dl>
    </section>

    <ToolsFacts v-if="!isAgentMode" id="file-text-count" :omit="['how']" />
    <ToolsGuide v-if="!isAgentMode" id="file-text-count" :related-title="content.relatedTitle" />
  </div>
</template>

<style scoped>
.ftc-tool { width: 100%; }
.ftc-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.ftc-breadcrumb a { color: inherit; text-decoration: none; transition: color 180ms ease; }
.ftc-breadcrumb a:hover { color: var(--color-primary); }
.ftc-breadcrumb :deep(svg), .ftc-breadcrumb .iconify { width: 13px; height: 13px; }
.ftc-heading { margin-bottom: 28px; }
.ftc-tool .ftc-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.ftc-tool .ftc-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }

/* One upload control on the page: 960px, centred, no fixed width on small screens. */
.ftc-entry, .ftc-workspace { width: 100%; max-width: 960px; margin-inline: auto; }
.ftc-formats { margin: 12px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; text-align: center; }

.ftc-file-card { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 14px 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.ftc-file-icon { display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; border-radius: 12px; background: color-mix(in srgb, var(--color-primary-container) 8%, white); color: var(--color-primary-container); }
.ftc-file-icon :deep(svg), .ftc-file-icon .iconify { width: 20px; height: 20px; }
.ftc-file-main { flex: 1 1 auto; min-width: 0; }
.ftc-tool .ftc-filename { margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 14px; font-weight: 600; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.ftc-tool .ftc-file-meta { margin: 2px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.ftc-file-meta-quiet { color: var(--color-outline); }
.ftc-file-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 6px; }
.ftc-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 36px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 10px; background: white; color: var(--color-on-surface); font: inherit; font-size: 13px; font-weight: 550; line-height: 20px; transition: background 160ms ease, color 160ms ease, border-color 160ms ease; }
.ftc-action :deep(svg), .ftc-action .iconify { width: 15px; height: 15px; }
.ftc-action:hover { background: var(--color-surface-container-low); border-color: color-mix(in srgb, var(--color-primary-container) 32%, transparent); color: var(--color-primary); }

.ftc-status { margin: 12px 0 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.ftc-error { display: flex; align-items: flex-start; gap: 7px; margin: 12px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.ftc-entry .ftc-error { justify-content: center; }
.ftc-error :deep(svg), .ftc-error .iconify { flex: 0 0 auto; width: 16px; height: 16px; margin-top: 2px; }

.ftc-stats { display: flex; flex-direction: column; gap: 12px; margin-top: 16px; padding: 18px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.ftc-tool .ftc-stats-title { margin: 0; color: var(--color-secondary); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 16px; text-transform: uppercase; }
.ftc-primary { padding: 16px; border: 1px solid color-mix(in srgb, var(--color-primary-container) 18%, transparent); border-radius: 14px; background: color-mix(in srgb, var(--color-primary-container) 5%, white); }
.ftc-tool .ftc-primary-label, .ftc-tool .ftc-tile-label, .ftc-tool .ftc-card-label { margin: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.ftc-tool .ftc-primary-value { margin: 2px 0 4px; color: var(--color-primary); font-size: 46px; font-weight: 700; line-height: 1.05; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.ftc-tool .ftc-primary-hint { margin: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.ftc-highlights { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; }
.ftc-tile { min-width: 0; padding: 12px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 12px; background: var(--color-surface-container-lowest); }
.ftc-tool .ftc-tile-value { margin: 2px 0 0; color: var(--color-on-surface); font-size: 24px; font-weight: 650; line-height: 30px; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.ftc-tool .ftc-tile-time { font-size: 20px; overflow-wrap: anywhere; }
.ftc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 0; }
.ftc-card { min-width: 0; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--color-background) 60%, white); }
.ftc-tool .ftc-card-value { margin: 2px 0 0; color: var(--color-on-surface); font-size: 19px; font-weight: 650; line-height: 26px; font-variant-numeric: tabular-nums; }
.ftc-tool .ftc-card-hint { margin: 2px 0 0; color: var(--color-secondary); font-size: 11px; line-height: 15px; overflow-wrap: anywhere; }
.ftc-note { margin: 0; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); color: var(--color-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.ftc-note-quiet { padding-top: 0; border-top: 0; font-size: 11px; line-height: 16px; }

.ftc-section { width: 100%; max-width: 960px; margin: 40px auto 0; }
.ftc-tool .ftc-section h2 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 22px; font-weight: 650; line-height: 1.3; letter-spacing: -.015em; }
.ftc-steps { margin: 0; padding-left: 20px; color: var(--color-secondary); font-size: 14px; line-height: 1.7; }
.ftc-steps li + li { margin-top: 6px; }
.ftc-paragraph { margin: 0 0 12px; color: var(--color-secondary); font-size: 14px; line-height: 1.75; overflow-wrap: anywhere; }
.ftc-faq { margin: 0; display: grid; gap: 16px; }
.ftc-faq dt { color: var(--color-on-surface); font-size: 15px; font-weight: 600; line-height: 1.5; }
.ftc-faq dd { margin: 6px 0 0; color: var(--color-secondary); font-size: 14px; line-height: 1.7; overflow-wrap: anywhere; }

@media (max-width: 719px) {
  .ftc-file-card { flex-wrap: wrap; }
  .ftc-file-actions { width: 100%; }
  .ftc-action { flex: 1 1 0; min-height: 44px; }
}

@media (max-width: 639px) {
  .ftc-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .ftc-tool .ftc-heading h1 { font-size: 34px; line-height: 1.15; }
  .ftc-tool .ftc-heading p { font-size: 14px; }
  .ftc-file-card, .ftc-stats { border-radius: 14px; }
  .ftc-tool .ftc-primary-value { font-size: 40px; }
}

@media (prefers-reduced-motion: reduce) {
  .ftc-breadcrumb a, .ftc-action { transition: none; }
}
</style>
