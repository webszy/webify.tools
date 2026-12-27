<script setup lang="ts">
import { agentContractVersion, type AgentToolState } from '~/agent/contract'
import { analyzeText } from '~/processing/text-stats/analyze'
import { LARGE_THROTTLE_THRESHOLD, THROTTLE_THRESHOLD, type TextStats } from '~/processing/text-stats/types'
import { readingTimeLabel, wordCounterCopy, type WordCounterMetricKey } from '~/data/word-counter-content'

definePageMeta({ layout: 'default' })

const { t, locale, htmlLang, localePath } = useI18n()
const tool = useLocalizedTool('word-counter')
const category = useCategoryCopy('text-tools')
const { mode, isAgentMode } = useAgentMode()
if (!isAgentMode.value) useToolStats()

usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
if (!isAgentMode.value) useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: category.value.name, path: localePath('/text-tools') },
  { name: tool.value.name, path: localePath('/text-tools/word-counter') },
])

const content = computed(() => wordCounterCopy(locale.value))

const mounted = ref(false)
const inputRevision = ref(0)
const draft = ref('')
// A real input event, even for the initially empty editor, authorizes a new
// snapshot. Keep the draft private and bind only its revision and the counts.
const text = computed({
  get: () => draft.value,
  set(value: string) {
    draft.value = value
    inputRevision.value++
    updateStats(value)
  },
})
const stats = shallowRef<TextStats>(analyzeText(''))
const updating = ref(false)
const clipboardError = ref('')
const copied = ref(false)
const editor = useTemplateRef<HTMLTextAreaElement>('editor')
const editorId = useId()
const statsHeadingId = useId()
let statsTimer: ReturnType<typeof setTimeout> | undefined
let copiedTimer: ReturnType<typeof setTimeout> | undefined

// Counting is local and synchronous. Short text updates immediately; long text
// is throttled so typing stays smooth on large documents.
function updateStats(value: string) {
  resetFeedback()
  updating.value = value.length >= THROTTLE_THRESHOLD
  if (!updating.value) {
    if (statsTimer) { clearTimeout(statsTimer); statsTimer = undefined }
    stats.value = analyzeText(value)
    return
  }
  if (statsTimer) return
  const delay = value.length >= LARGE_THROTTLE_THRESHOLD ? 400 : 120
  statsTimer = setTimeout(() => {
    statsTimer = undefined
    stats.value = analyzeText(text.value)
    updating.value = false
  }, delay)
}

const agentState = computed<AgentToolState>(() => {
  if (!mounted.value) return 'mounting'
  if (!inputRevision.value) return 'idle'
  return updating.value ? 'processing' : 'completed'
})
const current = computed(() => agentState.value === 'completed')
const resultBinding = computed(() => current.value ? {
  'data-agent-input-revision': inputRevision.value,
  'data-agent-execution-id': inputRevision.value,
  'data-agent-outcome': 'stats',
} : {})

const hasText = computed(() => text.value.length > 0)
const numberFormat = computed(() => new Intl.NumberFormat(htmlLang.value))
function formatNumber(value: number) {
  return updating.value ? '—' : numberFormat.value.format(value)
}

const readingTime = computed(() => updating.value ? '—' : readingTimeLabel(content.value, stats.value.readingSeconds))
const metricCards = computed(() => (Object.keys(content.value.metrics) as WordCounterMetricKey[]).map(key => ({
  key,
  ...content.value.metrics[key],
  value: formatNumber(stats.value[key]),
})))


function resetFeedback() {
  clipboardError.value = ''
  if (copiedTimer) { clearTimeout(copiedTimer); copiedTimer = undefined }
  copied.value = false
}

async function insertAtSelection(value: string) {
  const element = editor.value
  if (!element) {
    text.value += value
    return
  }
  const start = element.selectionStart ?? text.value.length
  const end = element.selectionEnd ?? start
  text.value = `${text.value.slice(0, start)}${value}${text.value.slice(end)}`
  const caret = start + value.length
  await nextTick()
  element.focus()
  element.setSelectionRange(caret, caret)
}

async function pasteText() {
  resetFeedback()
  const clipboard = navigator.clipboard
  if (!clipboard?.readText) {
    clipboardError.value = content.value.pasteFailed
    return
  }
  try {
    const value = await clipboard.readText()
    if (value) await insertAtSelection(value)
  }
  catch {
    clipboardError.value = content.value.pasteFailed
  }
}

async function copyText() {
  resetFeedback()
  if (!text.value) return
  const clipboard = navigator.clipboard
  if (!clipboard?.writeText) {
    clipboardError.value = content.value.copyFailed
    return
  }
  const source = text.value
  try {
    await clipboard.writeText(source)
    if (text.value !== source) return
    copied.value = true
    copiedTimer = setTimeout(() => { copied.value = false; copiedTimer = undefined }, 2400)
  }
  catch {
    if (text.value === source) clipboardError.value = content.value.copyFailed
  }
}

function clearText() {
  resetFeedback()
  text.value = ''
  editor.value?.focus()
}

onMounted(() => { mounted.value = true })
useAgentDocument(() => {
  mounted.value = false
  text.value = ''
  if (editor.value) editor.value.value = ''
})
onBeforeUnmount(() => {
  if (statsTimer) clearTimeout(statsTimer)
  if (copiedTimer) clearTimeout(copiedTimer)
})
</script>

<template>
  <div class="wc-tool">
    <nav v-if="!isAgentMode" :aria-label="t('common.breadcrumb')" class="wc-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/text-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>

    <header class="wc-heading">
      <ToolsPageTitle><h1>{{ tool.name }}</h1></ToolsPageTitle>
      <AgentModeBar v-if="isAgentMode" />
      <p v-else>{{ tool.description }}</p>
    </header>

    <section
      class="wc-workspace"
      data-agent-tool="word-counter"
      :data-agent-mode="mode"
      :data-agent-version="agentContractVersion"
      :data-agent-state="agentState"
      :data-agent-input-revision="inputRevision"
      :data-agent-execution-id="inputRevision"
      :data-agent-execution-revision="inputRevision || undefined"
      v-bind="resultBinding"
    >
      <div class="wc-editor">
        <div class="wc-editor-bar">
          <label :for="editorId" class="wc-editor-label">{{ content.editorLabel }}</label>
          <div class="wc-editor-actions">
            <button v-if="!isAgentMode" type="button" class="wc-action" @click="pasteText">
              <UIcon name="i-lucide-clipboard-paste" aria-hidden="true" />{{ content.paste }}
            </button>
            <button v-if="!isAgentMode" type="button" class="wc-action" :disabled="!hasText" @click="copyText">
              <UIcon name="i-lucide-copy" aria-hidden="true" />{{ content.copy }}
            </button>
            <button type="button" class="wc-action" :disabled="!hasText" @click="clearText">
              <UIcon name="i-lucide-eraser" aria-hidden="true" />{{ content.clear }}
            </button>
          </div>
        </div>
        <textarea
          :id="editorId"
          ref="editor"
          v-model="text"
          data-agent-id="editor"
          class="wc-textarea"
          :placeholder="content.placeholder"
          autocomplete="off"
          :spellcheck="!isAgentMode"
        />
        <p v-if="clipboardError" class="wc-alert" role="alert">
          <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ clipboardError }}
        </p>
        <p v-else-if="copied" class="wc-copied" role="status">{{ content.copied }}</p>
      </div>

      <aside
        class="wc-stats" :aria-labelledby="statsHeadingId" :aria-busy="updating"
        :data-agent-id="current ? 'result' : undefined" v-bind="resultBinding"
      >
        <h2 :id="statsHeadingId" class="wc-stats-title">{{ content.statsTitle }}</h2>

        <div class="wc-primary">
          <p class="wc-primary-label">{{ content.totalLabel }}</p>
          <p class="wc-primary-value" data-agent-field="totalWords" :data-agent-value="current ? stats.totalWords : undefined">{{ formatNumber(stats.totalWords) }}</p>
          <p class="wc-primary-hint" data-agent-field="numericTokens" :data-agent-value="current ? stats.numericTokens : undefined">{{ updating ? t('common.processing') : content.totalHint }}</p>
        </div>

        <div class="wc-highlights">
          <div class="wc-tile">
            <p class="wc-tile-label">{{ content.charactersLabel }}</p>
            <p class="wc-tile-value" data-agent-field="characters" :data-agent-value="current ? stats.characters : undefined">{{ formatNumber(stats.characters) }}</p>
          </div>
          <div class="wc-tile">
            <p class="wc-tile-label">{{ content.readingTimeLabel }}</p>
            <p class="wc-tile-value wc-tile-time" data-agent-field="readingSeconds" :data-agent-value="current ? stats.readingSeconds : undefined">{{ readingTime }}</p>
          </div>
        </div>

        <dl class="wc-grid">
          <div v-for="metric in metricCards" :key="metric.key" class="wc-card">
            <dt class="wc-card-label">{{ metric.label }}</dt>
            <dd class="wc-card-value" :data-agent-field="metric.key" :data-agent-value="current ? stats[metric.key] : undefined">{{ metric.value }}</dd>
            <p class="wc-card-hint">{{ metric.hint }}</p>
          </div>
        </dl>

        <p class="wc-note">{{ content.totalNote }}</p>
        <p class="wc-note wc-note-quiet">{{ content.readingTimeNote }}</p>
      </aside>
    </section>

    <template v-if="!isAgentMode">
      <section class="wc-section">
        <h2>{{ content.howToTitle }}</h2>
        <ol class="wc-steps">
          <li v-for="step in content.howToSteps" :key="step">{{ step }}</li>
        </ol>
      </section>

      <section class="wc-section">
        <h2>{{ content.howItWorksTitle }}</h2>
        <p v-for="paragraph in content.howItWorksParagraphs" :key="paragraph" class="wc-paragraph">{{ paragraph }}</p>
      </section>

      <section class="wc-section">
        <h2>{{ content.faqTitle }}</h2>
        <dl class="wc-faq">
          <div v-for="item in content.faqItems" :key="item.question">
            <dt>{{ item.question }}</dt>
            <dd>{{ item.answer }}</dd>
          </div>
        </dl>
      </section>

      <ToolsFacts id="word-counter" :omit="['how']" />
      <ToolsGuide id="word-counter" :related-title="content.relatedTitle" />
    </template>
  </div>
</template>

<style scoped>
.wc-tool { width: 100%; }
.wc-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.wc-breadcrumb a { color: inherit; text-decoration: none; transition: color 180ms ease; }
.wc-breadcrumb a:hover { color: var(--color-primary); }
.wc-breadcrumb :deep(svg), .wc-breadcrumb .iconify { width: 13px; height: 13px; }
.wc-heading { margin-bottom: 28px; }
.wc-tool .wc-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.wc-tool .wc-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }

.wc-workspace { display: grid; gap: 16px; align-items: stretch; }
.wc-editor, .wc-stats { border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.wc-editor { display: flex; flex-direction: column; gap: 12px; padding: 16px; }
.wc-editor-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
.wc-tool .wc-editor-label { color: var(--color-on-surface); font-size: 13px; font-weight: 600; line-height: 20px; }
.wc-editor-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.wc-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 36px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 10px; background: white; color: var(--color-on-surface); font: inherit; font-size: 13px; font-weight: 550; line-height: 20px; transition: background 160ms ease, color 160ms ease, border-color 160ms ease; }
.wc-action :deep(svg), .wc-action .iconify { width: 15px; height: 15px; }
.wc-action:hover:not(:disabled) { background: var(--color-surface-container-low); border-color: color-mix(in srgb, var(--color-primary-container) 32%, transparent); color: var(--color-primary); }
.wc-action:disabled { color: color-mix(in srgb, var(--color-secondary) 55%, white); cursor: not-allowed; }

.wc-textarea { flex: 1 1 auto; width: 100%; min-width: 0; min-height: 300px; padding: 14px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 12px; background: var(--color-surface-container-lowest); color: var(--color-on-surface); font: inherit; font-size: 16px; line-height: 26px; resize: vertical; overflow-wrap: anywhere; }
.wc-textarea::placeholder { color: var(--color-secondary); }
.wc-textarea:focus { border-color: var(--color-primary-container); outline: 2px solid color-mix(in srgb, var(--color-primary-container) 22%, transparent); outline-offset: 1px; }

.wc-alert, .wc-copied { display: flex; align-items: flex-start; gap: 7px; margin: 0; font-size: 13px; line-height: 20px; }
.wc-alert { color: var(--color-error); }
.wc-copied { color: var(--color-primary); }
.wc-alert :deep(svg), .wc-alert .iconify, .wc-copied :deep(svg), .wc-copied .iconify { flex: 0 0 auto; width: 16px; height: 16px; margin-top: 2px; }

.wc-stats { display: flex; flex-direction: column; gap: 12px; padding: 18px; }
.wc-tool .wc-stats-title { margin: 0; color: var(--color-secondary); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 16px; text-transform: uppercase; }
.wc-primary { padding: 16px; border: 1px solid color-mix(in srgb, var(--color-primary-container) 18%, transparent); border-radius: 14px; background: color-mix(in srgb, var(--color-primary-container) 5%, white); }
.wc-tool .wc-primary-label, .wc-tool .wc-tile-label, .wc-tool .wc-card-label { margin: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.wc-tool .wc-primary-value { margin: 2px 0 4px; color: var(--color-primary); font-size: 46px; font-weight: 700; line-height: 1.05; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
.wc-tool .wc-primary-hint { margin: 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.wc-highlights { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.wc-tile { min-width: 0; padding: 12px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 12px; background: var(--color-surface-container-lowest); }
.wc-tool .wc-tile-value { margin: 2px 0 0; color: var(--color-on-surface); font-size: 24px; font-weight: 650; line-height: 30px; letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
.wc-tool .wc-tile-time { font-size: 20px; overflow-wrap: anywhere; }
.wc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 0; }
.wc-card { min-width: 0; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--color-background) 60%, white); }
.wc-tool .wc-card-value { margin: 2px 0 0; color: var(--color-on-surface); font-size: 19px; font-weight: 650; line-height: 26px; font-variant-numeric: tabular-nums; }
.wc-tool .wc-card-hint { margin: 2px 0 0; color: var(--color-secondary); font-size: 11px; line-height: 15px; overflow-wrap: anywhere; }
.wc-note { margin: 0; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 45%, transparent); color: var(--color-secondary); font-size: 12px; line-height: 18px; overflow-wrap: anywhere; }
.wc-note-quiet { padding-top: 0; border-top: 0; font-size: 11px; line-height: 16px; }

.wc-section { width: 100%; max-width: 960px; margin: 40px auto 0; }
.wc-tool .wc-section h2 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 22px; font-weight: 650; line-height: 1.3; letter-spacing: -.015em; }
.wc-steps { margin: 0; padding-left: 20px; color: var(--color-secondary); font-size: 14px; line-height: 1.7; }
.wc-steps li + li { margin-top: 6px; }
.wc-paragraph { margin: 0 0 12px; color: var(--color-secondary); font-size: 14px; line-height: 1.75; overflow-wrap: anywhere; }
.wc-faq { margin: 0; display: grid; gap: 16px; }
.wc-faq dt { color: var(--color-on-surface); font-size: 15px; font-weight: 600; line-height: 1.5; }
.wc-faq dd { margin: 6px 0 0; color: var(--color-secondary); font-size: 14px; line-height: 1.7; overflow-wrap: anywhere; }

@media (min-width: 880px) {
  .wc-workspace { grid-template-columns: minmax(0, 1fr) 340px; }
}

@media (max-width: 879px) {
  .wc-textarea { min-height: 220px; }
}

@media (max-width: 719px) {
  .wc-editor-actions { margin-left: 0; width: 100%; }
  .wc-action { flex: 1 1 0; min-height: 44px; }
}

@media (max-width: 639px) {
  .wc-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .wc-tool .wc-heading h1 { font-size: 34px; line-height: 1.15; }
  .wc-tool .wc-heading p { font-size: 14px; }
  .wc-editor, .wc-stats { border-radius: 14px; }
  .wc-tool .wc-primary-value { font-size: 40px; }
}

@media (prefers-reduced-motion: reduce) {
  .wc-breadcrumb a, .wc-action { transition: none; }
}
</style>
