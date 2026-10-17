<script setup lang="ts">
import type { ToolId } from '~/data/tools'
import { documentViewerCopy } from '~/data/document-viewer-content'
import { formatImageBytes } from '~/processing/image-compression/image'
import { VIEWER_ACCEPT } from '~/processing/document-viewer/detect'
import {
  VIEWER_TOO_LARGE_MESSAGE,
  VIEWER_UNSUPPORTED_MESSAGE,
} from '~/processing/document-viewer/messages'
import type { ViewerPhase } from '~/processing/document-viewer/types'
import { openDocument, VIEWER_MAX_BYTES, type OpenedDocument } from '~/processing/document-viewer/viewer'
import DocumentBlocks from '~/components/document/DocumentBlocks.vue'
import DocumentPdfPages from '~/components/document/DocumentPdfPages.vue'
import DocumentSurface from '~/components/document/DocumentSurface.vue'
import DocumentText from '~/components/document/DocumentText.vue'

definePageMeta({ layout: 'default' })

const { t, tp, locale, htmlLang, localePath } = useI18n()
const tool = useLocalizedTool('document-viewer')
const category = useCategoryCopy('document-tools')
const { localizedTools } = useLocalizedTools()
const userMessage = useUserMessage()
useToolStats()

usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: category.value.name, path: localePath('/document-tools') },
  { name: tool.value.name, path: localePath('/document-tools/document-viewer') },
])

const content = computed(() => documentViewerCopy(locale.value))

const file = shallowRef<File | null>(null)
const opened = shallowRef<OpenedDocument | null>(null)
const reading = ref(false)
const statusVisible = ref(false)
const phase = ref<ViewerPhase>('reading')
const error = ref('')
const pickerArea = useTemplateRef<HTMLElement>('pickerArea')
const previewHeadingId = useId()
let controller: AbortController | undefined
let generation = 0
let statusTimer: ReturnType<typeof setTimeout> | undefined

/** Real pipeline phases, so the status line never invents progress. */
const statusText = computed(() => {
  if (phase.value === 'verifying') return content.value.verifying
  if (phase.value === 'parsing') return content.value.parsing
  if (phase.value === 'rendering') return content.value.rendering
  return content.value.reading
})

const document = computed(() => opened.value?.document ?? null)
const pdf = computed(() => opened.value?.pdf ?? null)
const formatLabel = computed(() => document.value?.meta.format.toUpperCase() ?? '')
const fileMeta = computed(() => {
  if (!file.value || !document.value) return ''
  const parts = [formatLabel.value, formatImageBytes(file.value.size)]
  if (document.value.meta.pageCount != null) parts.push(tp('common.pageCount', document.value.meta.pageCount))
  return parts.join(' · ')
})

const relatedIds = ['merge-pdf', 'split-pdf', 'file-text-count', 'exif-viewer'] as const satisfies readonly ToolId[]
const relatedTools = computed(() => relatedIds.flatMap(id => localizedTools.value.filter(item => item.id === id)))

function clearStatusTimer() {
  clearTimeout(statusTimer)
  statusTimer = undefined
}

function release() {
  const current = opened.value
  opened.value = null
  if (current) void current.destroy()
}

function reset() {
  generation += 1
  controller?.abort()
  controller = undefined
  clearStatusTimer()
  file.value = null
  reading.value = false
  statusVisible.value = false
  phase.value = 'reading'
  error.value = ''
  release()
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
  const current = new AbortController()
  controller = current
  file.value = selected
  reading.value = true
  phase.value = 'reading'
  // Only surface the status if opening actually takes a moment.
  statusTimer = setTimeout(() => { if (token === generation) statusVisible.value = true }, 200)

  try {
    const result = await openDocument(selected, {
      signal: current.signal,
      window: import.meta.client ? window : undefined,
      blockedImageText: content.value.blockedImageNote,
      onPhase: (next) => { if (token === generation) phase.value = next },
    })
    // A replaced file's late result must not overwrite the current selection.
    if (token !== generation || current.signal.aborted) {
      void result.destroy()
      return
    }
    opened.value = result
    phase.value = 'rendering'
  }
  catch (cause) {
    if (token !== generation || current.signal.aborted) return
    error.value = cause instanceof Error ? cause.message : ''
    file.value = null
    release()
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
  // The picker already reports the "too many files" case inline.
  if (selection.code === 'count') return
  error.value = selection.code === 'size' ? VIEWER_TOO_LARGE_MESSAGE : VIEWER_UNSUPPORTED_MESSAGE
}

onBeforeUnmount(reset)
</script>

<template>
  <div class="dv-tool">
    <nav :aria-label="t('common.breadcrumb')" class="dv-breadcrumb">
      <NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <NuxtLink :to="localePath('/document-tools')">{{ category.name }}</NuxtLink>
      <UIcon name="i-lucide-chevron-right" aria-hidden="true" />
      <span aria-current="page">{{ tool.name }}</span>
    </nav>

    <header class="dv-heading">
      <h1>{{ tool.name }}</h1>
      <p>{{ tool.description }}</p>
    </header>

    <div v-if="!file" ref="pickerArea" class="dv-entry">
      <FilePicker
        :accept="VIEWER_ACCEPT"
        :primary-text="content.drop"
        :max-file-size="VIEWER_MAX_BYTES"
        :multiple="false"
        :local-only="true"
        @select="selectFile"
        @invalid="invalidSelection"
      />
      <p class="dv-formats">{{ content.formats }}</p>
      <p v-if="error" class="dv-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}
      </p>
    </div>

    <section v-else class="dv-workspace" :aria-busy="reading" :aria-label="content.workspaceTitle">
      <div class="dv-file-card">
        <span class="dv-file-icon" aria-hidden="true"><UIcon name="i-lucide-file-text" /></span>
        <div class="dv-file-main">
          <h2 class="dv-filename" :title="file.name">{{ file.name }}</h2>
          <p v-if="fileMeta" class="dv-file-meta">{{ fileMeta }}</p>
          <p v-else class="dv-file-meta dv-file-meta-quiet">{{ formatImageBytes(file.size) }}</p>
        </div>
        <div class="dv-file-actions">
          <button type="button" class="dv-action" @click="replaceFile">
            <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ content.replace }}
          </button>
          <button type="button" class="dv-action" @click="reset">
            <UIcon name="i-lucide-x" aria-hidden="true" />{{ content.reset }}
          </button>
        </div>
      </div>

      <p v-if="statusVisible" class="dv-status" role="status">{{ statusText }}</p>
      <p v-if="error" class="dv-error" role="alert">
        <UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}
      </p>

      <template v-if="document">
        <p v-if="document.meta.truncated" class="dv-note">{{ content.truncatedNote }}</p>

        <div class="dv-preview" :aria-labelledby="previewHeadingId">
          <h2 :id="previewHeadingId" class="dv-preview-title">{{ content.previewTitle }}</h2>

          <DocumentText
            v-if="document.kind === 'text'"
            :text="document.text"
            :title="content.previewTitle"
          />

          <DocumentBlocks
            v-else-if="document.kind === 'blocks'"
            :blocks="document.blocks"
            :title="content.previewTitle"
          />

          <DocumentSurface
            v-else-if="document.kind === 'html'"
            :html="document.html"
            :title="content.previewTitle"
            :lang="htmlLang"
          />

          <DocumentPdfPages
            v-else-if="document.kind === 'pdf' && pdf"
            :pdf="pdf"
            :total-pages="document.pageCount"
            :title="content.previewTitle"
            :page-label-template="content.pageLabel"
            :previous-label="content.previousPage"
            :next-label="content.nextPage"
          />
        </div>

        <section v-if="document.kind === 'html' && document.links.length" class="dv-links">
          <h2>{{ content.linksTitle }}</h2>
          <p class="dv-links-hint">{{ content.linksHint }}</p>
          <ul class="dv-links-list">
            <li v-for="link in document.links" :key="link">
              <a :href="link" target="_blank" rel="noopener noreferrer">{{ link }}</a>
            </li>
          </ul>
        </section>
      </template>
    </section>

    <section class="dv-section dv-security">
      <h2>{{ content.securityTitle }}</h2>
      <ul class="dv-security-list">
        <li v-for="point in content.securityPoints" :key="point">
          <UIcon name="i-lucide-shield-check" aria-hidden="true" />
          <span>{{ point }}</span>
        </li>
      </ul>
    </section>

    <section class="dv-section">
      <h2>{{ content.howToTitle }}</h2>
      <ol class="dv-steps">
        <li v-for="step in content.howToSteps" :key="step">{{ step }}</li>
      </ol>
    </section>

    <section class="dv-section">
      <h2>{{ content.howItWorksTitle }}</h2>
      <p v-for="paragraph in content.howItWorksParagraphs" :key="paragraph" class="dv-paragraph">{{ paragraph }}</p>
    </section>

    <section class="dv-section">
      <h2>{{ content.faqTitle }}</h2>
      <dl class="dv-faq">
        <div v-for="item in content.faqItems" :key="item.question">
          <dt>{{ item.question }}</dt>
          <dd>{{ item.answer }}</dd>
        </div>
      </dl>
    </section>

    <ToolsFacts id="document-viewer" />

    <section class="dv-section dv-related">
      <h2>{{ content.relatedTitle }}</h2>
      <div class="dv-related-grid">
        <ToolsCard v-for="item in relatedTools" :key="item.url" v-bind="item" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.dv-tool { width: 100%; }
.dv-breadcrumb { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.dv-breadcrumb a { color: inherit; text-decoration: none; transition: color 180ms ease; }
.dv-breadcrumb a:hover { color: var(--color-primary); }
.dv-breadcrumb :deep(svg), .dv-breadcrumb .iconify { width: 13px; height: 13px; }
.dv-heading { margin-bottom: 28px; }
.dv-tool .dv-heading h1 { margin: 0 0 12px; color: var(--color-on-surface); font-size: 42px; line-height: 1.12; font-weight: 700; letter-spacing: -.035em; }
.dv-tool .dv-heading p { margin: 0; color: var(--color-secondary); font-size: 15px; line-height: 1.6; }

/* One upload control on the page: 960px, centred, no fixed width on small screens. */
.dv-entry, .dv-workspace { width: 100%; max-width: 960px; margin-inline: auto; }
.dv-formats { margin: 12px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; text-align: center; }

.dv-file-card { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 14px 16px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.dv-file-icon { display: grid; place-items: center; flex: 0 0 auto; width: 40px; height: 40px; border-radius: 12px; background: color-mix(in srgb, var(--color-primary-container) 8%, white); color: var(--color-primary-container); }
.dv-file-icon :deep(svg), .dv-file-icon .iconify { width: 20px; height: 20px; }
.dv-file-main { flex: 1 1 auto; min-width: 0; }
.dv-tool .dv-filename { margin: 0; overflow: hidden; color: var(--color-on-surface); font-size: 14px; font-weight: 600; line-height: 20px; text-overflow: ellipsis; white-space: nowrap; }
.dv-tool .dv-file-meta { margin: 2px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.dv-file-meta-quiet { color: var(--color-outline); }
.dv-file-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 6px; }
.dv-action { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 36px; padding: 6px 10px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 70%, transparent); border-radius: 10px; background: white; color: var(--color-on-surface); font: inherit; font-size: 13px; font-weight: 550; line-height: 20px; transition: background 160ms ease, color 160ms ease, border-color 160ms ease; }
.dv-action :deep(svg), .dv-action .iconify { width: 15px; height: 15px; }
.dv-action:hover { background: var(--color-surface-container-low); border-color: color-mix(in srgb, var(--color-primary-container) 32%, transparent); color: var(--color-primary); }

.dv-status { margin: 12px 0 0; color: var(--color-secondary); font-size: 13px; line-height: 20px; }
.dv-error { display: flex; align-items: flex-start; gap: 7px; margin: 12px 0 0; color: var(--color-error); font-size: 13px; line-height: 20px; }
.dv-entry .dv-error { justify-content: center; }
.dv-error :deep(svg), .dv-error .iconify { flex: 0 0 auto; width: 16px; height: 16px; margin-top: 2px; }
.dv-note { margin: 12px 0 0; color: var(--color-secondary); font-size: 12px; line-height: 18px; }

.dv-preview { margin-top: 16px; }
.dv-tool .dv-preview-title { margin: 0 0 10px; color: var(--color-secondary); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 16px; text-transform: uppercase; }

.dv-links { margin-top: 16px; padding: 16px 18px; border: 1px solid color-mix(in srgb, var(--color-outline-variant) 55%, transparent); border-radius: 16px; background: white; box-shadow: 0 1px 2px rgb(11 28 48 / 5%); }
.dv-tool .dv-links h2 { margin: 0 0 6px; color: var(--color-on-surface); font-size: 15px; font-weight: 600; line-height: 22px; }
.dv-links-hint { margin: 0 0 10px; color: var(--color-secondary); font-size: 12px; line-height: 18px; }
.dv-links-list { display: grid; gap: 6px; margin: 0; padding-left: 18px; }
.dv-links-list a { color: var(--color-primary); font-size: 13px; line-height: 20px; overflow-wrap: anywhere; }

.dv-section { width: 100%; max-width: 960px; margin: 40px auto 0; }
.dv-tool .dv-section h2 { margin: 0 0 14px; color: var(--color-on-surface); font-size: 22px; font-weight: 650; line-height: 1.3; letter-spacing: -.015em; }
.dv-security { padding: 20px; border: 1px solid color-mix(in srgb, var(--color-primary-container) 18%, transparent); border-radius: 16px; background: color-mix(in srgb, var(--color-primary-container) 4%, white); }
.dv-security-list { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
.dv-security-list li { display: flex; align-items: flex-start; gap: 9px; color: var(--color-secondary); font-size: 13px; line-height: 1.65; overflow-wrap: anywhere; }
.dv-security-list :deep(svg), .dv-security-list .iconify { flex: 0 0 auto; width: 15px; height: 15px; margin-top: 3px; color: var(--color-primary-container); }
.dv-steps { margin: 0; padding-left: 20px; color: var(--color-secondary); font-size: 14px; line-height: 1.7; }
.dv-steps li + li { margin-top: 6px; }
.dv-paragraph { margin: 0 0 12px; color: var(--color-secondary); font-size: 14px; line-height: 1.75; overflow-wrap: anywhere; }
.dv-faq { margin: 0; display: grid; gap: 16px; }
.dv-faq dt { color: var(--color-on-surface); font-size: 15px; font-weight: 600; line-height: 1.5; }
.dv-faq dd { margin: 6px 0 0; color: var(--color-secondary); font-size: 14px; line-height: 1.7; overflow-wrap: anywhere; }
.dv-related { margin-bottom: 8px; }
.dv-related-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.dv-related-grid :deep(.tool-card h3),
.dv-related-grid :deep(.tool-card p) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dv-related-grid :deep(.tool-card h3) { -webkit-line-clamp: 2; }
.dv-related-grid :deep(.tool-card p) { -webkit-line-clamp: 3; }

@media (min-width: 880px) {
  .dv-related-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}

@media (max-width: 719px) {
  .dv-file-card { flex-wrap: wrap; }
  .dv-file-actions { width: 100%; }
  .dv-action { flex: 1 1 0; min-height: 44px; }
}

@media (max-width: 639px) {
  .dv-breadcrumb { gap: 6px; margin-bottom: 18px; font-size: 11px; }
  .dv-tool .dv-heading h1 { font-size: 34px; line-height: 1.15; }
  .dv-tool .dv-heading p { font-size: 14px; }
  .dv-file-card, .dv-links, .dv-security { border-radius: 14px; }
  .dv-related-grid { grid-template-columns: minmax(0, 1fr); }
}

@media (prefers-reduced-motion: reduce) {
  .dv-breadcrumb a, .dv-action { transition: none; }
}
</style>
