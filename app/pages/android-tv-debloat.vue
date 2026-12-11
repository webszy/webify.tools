<script setup lang="ts">
import ReviewPackages from '~/components/android-tv-debloat/ReviewPackages.vue'
import ScriptExport from '~/components/android-tv-debloat/ScriptExport.vue'
import SetupGuide from '~/components/android-tv-debloat/SetupGuide.vue'
import ToolStory from '~/components/tools/ToolStory.vue'
import { fill } from '~/i18n/translate'
import type { AdbSettings } from '~/processing/android-tv-debloat/adb'
import { maxPackageCount, maxPackageListLength, parsePackageList, type ParsedPackageList } from '~/processing/android-tv-debloat/package-list'
import { pageCanonicalUrl } from '~/utils/locale-seo'
import { serializeStructuredData } from '~/utils/structured-data'

const id = 'android-tv-debloat'
const faqId = `${id}-faq`
const route = useRoute()
const config = useRuntimeConfig()
const { htmlLang, locale, messages, t } = useI18n()
const tool = computed(() => messages.value.tools[id])
const category = useCategoryCopy('developer-tools')
const copy = computed(() => tool.value.ui)
const content = computed(() => tool.value.content)
const stages = [
  { id: 'setup', icon: 'i-lucide-terminal' },
  { id: 'import', icon: 'i-lucide-clipboard-paste' },
  { id: 'review', icon: 'i-lucide-list-filter' },
  { id: 'scripts', icon: 'i-lucide-file-code' },
] as const
type Stage = typeof stages[number]['id']
type ImportError = 'empty' | 'noPackages' | 'textLimit' | 'packageLimit'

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

const stage = ref<Stage>('setup')
const stageTitle = useTemplateRef<HTMLElement>('stageTitle')
const settings = ref<AdbSettings>({ system: 'windows', location: 'folder' })
const paste = ref('')
const analysis = shallowRef<ParsedPackageList>()
const importError = ref<ImportError>()
const selection = shallowRef<string[]>([])
const formatter = computed(() => new Intl.NumberFormat(htmlLang.value))
const error = computed(() => {
  if (!importError.value) return ''
  const limit = importError.value === 'textLimit' ? maxPackageListLength : maxPackageCount
  return fill(copy.value.import[importError.value], { limit: formatter.value.format(limit) })
})
const summary = computed(() => {
  const report = analysis.value
  if (!report || (!report.duplicates && !report.invalid && !report.ignored)) return ''
  const { format } = formatter.value
  return fill(copy.value.import.stats, { duplicates: format(report.duplicates), invalid: format(report.invalid), ignored: format(report.ignored) })
})
const invalidLines = computed(() => analysis.value?.invalidLines.length
  ? fill(copy.value.import.invalidLines, { lines: analysis.value.invalidLines.map(formatter.value.format).join(', ') })
  : '')

function available(target: Stage) {
  if (target === 'review') return Boolean(analysis.value?.packages.length)
  if (target === 'scripts') return selection.value.length > 0
  return true
}

async function showStage(target: Stage) {
  if (!available(target)) return
  stage.value = target
  await nextTick()
  stageTitle.value?.focus()
}

function analyze() {
  selection.value = []
  analysis.value = undefined
  importError.value = undefined
  if (paste.value.length <= maxPackageListLength && !paste.value.trim()) {
    importError.value = 'empty'
    return
  }

  const parsed = parsePackageList(paste.value)
  if (parsed.status !== 'parsed') {
    importError.value = parsed.status
    return
  }

  analysis.value = parsed.result
  if (!analysis.value.packages.length) {
    importError.value = 'noPackages'
    return
  }
  void showStage('review')
}

watch(paste, () => {
  selection.value = []
  analysis.value = undefined
  importError.value = undefined
}, { flush: 'sync' })
</script>

<template>
  <ToolsTransformToolPage :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/developer-tools">
    <div class="tv-workspace">
      <nav :aria-label="copy.workflow" class="tv-workflow">
        <ol>
          <li v-for="item in stages" :key="item.id">
            <UButton
              type="button"
              variant="ghost"
              color="neutral"
              :icon="item.icon"
              :label="copy.stages[item.id]"
              :aria-current="stage === item.id ? 'step' : undefined"
              :disabled="!available(item.id)"
              class="tv-stage-button"
              @click="showStage(item.id)"
            />
          </li>
        </ol>
      </nav>
      <section class="tv-panel" aria-labelledby="tv-active-stage">
        <div class="tv-panel-head">
          <h2 id="tv-active-stage" ref="stageTitle" tabindex="-1">{{ copy.stages[stage] }}</h2>
          <UButton
            v-if="stage === 'setup'"
            type="button"
            variant="outline"
            color="neutral"
            trailing-icon="i-lucide-arrow-right"
            :label="copy.skip"
            @click="showStage('import')"
          />
        </div>

        <div v-show="stage === 'setup'" class="tv-panel-body" data-tv-stage="setup">
          <SetupGuide v-model="settings" @import="showStage('import')" />
        </div>

        <form v-show="stage === 'import'" class="tv-panel-body" data-tv-stage="import" @submit.prevent="analyze">
          <p>{{ copy.guide.paste }}</p>
          <UFormField :label="copy.import.label" :description="copy.import.help" :error="error || undefined">
            <UTextarea
              v-model="paste"
              :rows="7"
              class="w-full"
              :ui="{ base: 'font-mono' }"
              placeholder="package:com.example.app"
              autocomplete="off"
              autocapitalize="off"
              :spellcheck="false"
            />
          </UFormField>
          <div v-if="error" role="alert" class="tv-error">
            <span class="sr-only">{{ error }}</span>
            <div v-if="summary">{{ summary }}</div>
            <div v-if="invalidLines">{{ invalidLines }}</div>
          </div>
          <div class="tv-actions">
            <UButton type="submit" class="tv-primary" trailing-icon="i-lucide-arrow-right" :label="copy.import.analyze" />
            <UButton type="button" color="neutral" variant="outline" :disabled="!paste" :label="t('common.clear')" @click="paste = ''" />
          </div>
        </form>

        <div v-if="analysis?.packages.length" v-show="stage === 'review'" class="tv-panel-body" data-tv-stage="review">
          <div v-if="summary" class="tv-import-report" role="status">
            <p>{{ summary }}</p>
            <p v-if="invalidLines">{{ invalidLines }}</p>
          </div>
          <ReviewPackages v-model="selection" :analysis="analysis" @export="showStage('scripts')" />
        </div>

        <div v-if="selection.length" v-show="stage === 'scripts'" class="tv-panel-body" data-tv-stage="scripts">
          <ScriptExport v-model="settings" :packages="selection" />
        </div>
      </section>
    </div>

    <ToolStory :story="tool.story" />
    <ToolsFacts :id="id" :omit="['how']" />
    <section class="tv-guide" aria-labelledby="tv-guide-title">
      <h2 id="tv-guide-title">{{ content.guideTitle }}</h2>
      <div v-for="item in content.sections" :key="item.title">
        <h3>{{ item.title }}</h3>
        <p>{{ item.body }}</p>
      </div>
    </section>
    <section :id="faqId" class="tv-guide" aria-labelledby="tv-faq-title">
      <h2 id="tv-faq-title">{{ content.faqTitle }}</h2>
      <dl>
        <div v-for="item in content.faq" :key="item.question">
          <dt>{{ item.question }}</dt>
          <dd>{{ item.answer }}</dd>
        </div>
      </dl>
    </section>
  </ToolsTransformToolPage>
</template>

<style scoped>
.tv-workspace {
  --tv-action: var(--color-primary-container);
  --tv-action-text: var(--color-on-primary-container);
  min-width: 0;
  border: 1px solid var(--color-outline-variant);
  border-radius: 20px;
  background: var(--color-surface-container-lowest);
  color: var(--color-on-surface);
  box-shadow: 0 1px 2px rgb(21 21 25 / 4%);
  overflow-wrap: anywhere;
}
.tv-workflow {
  padding: 10px;
  border-bottom: 1px solid var(--color-outline-variant);
  border-radius: 19px 19px 0 0;
  background: var(--color-surface-container-low);
}
.tv-workflow ol { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
.tv-stage-button { width: 100%; padding-inline: 8px; text-align: center; }
.tv-stage-button[aria-current="step"] { background: var(--color-primary-fixed); color: var(--color-primary); }
.tv-panel { padding: clamp(12px, 3vw, 26px); }
.tv-panel-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; margin-bottom: 14px; }
.tv-panel-head h2 { margin: 0; }
.tv-panel-body { display: grid; gap: 14px; min-width: 0; }
.tv-import-report { padding: 10px 12px; border-radius: 10px; background: var(--color-surface-container-low); }
.tv-guide { margin: 32px auto 0; padding-top: 24px; border-top: 1px solid var(--color-outline-variant); overflow-wrap: anywhere; }
.tv-guide h3, .tv-guide dt { font-weight: 600; }
.tv-guide > div + div, .tv-guide dl > div + div { margin-top: 14px; }
.tv-guide dd { color: var(--color-secondary); font-size: .8125rem; line-height: 1.6; }
.tv-workspace :deep(.tv-subheading) { font-size: 1rem; font-weight: 650; }
.tv-workspace :deep(.tv-actions) { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.tv-workspace :deep(.tv-primary) { background: var(--tv-action); color: var(--tv-action-text); }
.tv-workspace :deep(.tv-primary:hover:not(:disabled)) { background: color-mix(in srgb, var(--tv-action) 88%, var(--tv-action-text)); }
.tv-workspace :deep(.tv-radio) { display: flex; align-items: center; gap: 8px; min-height: 44px; padding-block: 4px; cursor: pointer; }
.tv-workspace :deep(input:is([type="radio"], [type="checkbox"])) { width: 16px; height: 16px; flex: 0 0 16px; accent-color: var(--color-primary-container); }
.tv-workspace :deep(.tv-details) { padding: 0 10px; border-radius: 8px; background: var(--color-surface-container-low); }
.tv-workspace :deep(.tv-details[open]) { padding-bottom: 10px; }
.tv-workspace :deep(summary) { min-height: 44px; padding-block: 12px; font-weight: 550; cursor: pointer; }
.tv-workspace :deep(.tv-error) { color: var(--color-error); font-size: .8125rem; }
.tv-workspace :deep(button) { max-width: 100%; }

@media (max-width: 767px) {
  .tv-workflow ol { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (prefers-color-scheme: dark) {
  .tv-workspace {
    color-scheme: dark;
    --color-surface-container-lowest: #24232a;
    --color-surface-container-low: #2d2b34;
    --color-surface-container: #34323d;
    --color-on-surface: #f1edf8;
    --color-secondary: #c6bfd3;
    --color-outline: #aaa3b8;
    --color-outline-variant: #514d5d;
    --color-primary: #d9c9ff;
    --color-primary-container: #ccb5ff;
    --color-primary-fixed: #403453;
    --color-error: #ffb5ae;
    --color-tertiary: #ffd9b4;
    --color-tertiary-fixed: #58412c;
    --color-tertiary-fixed-dim: #795c3e;
    --ui-bg: var(--color-surface-container-lowest);
    --ui-bg-muted: var(--color-surface-container-low);
    --ui-bg-elevated: var(--color-surface-container);
    --ui-border: var(--color-outline-variant);
    --ui-border-accented: #665e73;
    --ui-primary: var(--color-primary);
    --ui-text: var(--color-on-surface);
    --ui-text-muted: var(--color-secondary);
    --ui-text-dimmed: var(--color-outline);
    --ui-text-highlighted: var(--color-on-surface);
    --ui-error: var(--color-error);
    --ui-warning: #ffdc9e;
    --ui-success: #91e6bc;
    --tv-action-text: #231335;
  }
  .tv-workspace :deep([data-slot="indicator"]) { background: var(--color-primary-fixed); }
  .tv-workspace :deep([data-state="active"] > [data-slot="indicator"]) { color: var(--color-primary); }
}
</style>
