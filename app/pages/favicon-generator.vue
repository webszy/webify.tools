<script setup lang="ts">
import ToolStory from '~/components/tools/ToolStory.vue'
import { FAVICON_ACCEPT, FAVICON_MAX_BYTES, FAVICON_NAME_LIMITS, FAVICON_PADDING, MASKABLE_SAFE_RADIUS } from '~/processing/favicon/model'

const id = 'favicon-generator'
const category = useCategoryCopy('image-tools')
const { t, htmlLang, messages } = useI18n()
const tool = computed(() => messages.value.tools[id])
const guide = computed(() => tool.value.content)
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })

const {
  workspaceBinding, resultBinding, exported, state, canExport, invalidSelection, isAgentMode,
  copy, options, manifestOptions, siteName, shortName, source, preview, html, manifest, ready,
  reading, rendering, exporting, originalOpen, roundMask, readError, renderError, actionError,
  select, cancelReading, clear, downloadZip, downloadPart, copyCode, retryPreview,
} = useFaviconGenerator()

const picker = useTemplateRef('picker')
const replaceButton = useTemplateRef('replaceButton')
const original = computed(() => source.value ? [{ src: source.value.image.src, alt: copy.value.original, label: source.value.file.name }] : [])
const lowResolution = computed(() => source.value && !source.value.svg && Math.min(source.value.width, source.value.height) < 512)
const fileSize = computed(() => {
  const bytes = source.value?.file.size ?? 0
  const millions = bytes >= 1_000_000
  const thousands = bytes >= 1000
  return new Intl.NumberFormat(htmlLang.value, {
    style: 'unit', unit: millions ? 'megabyte' : thousands ? 'kilobyte' : 'byte', maximumFractionDigits: 2,
  }).format(bytes / (millions ? 1_000_000 : thousands ? 1000 : 1))
})
const alpha = computed(() => {
  const detected = source.value?.transparency
  return detected === true ? copy.value.alphaYes : detected === false ? copy.value.alphaNo : copy.value.alphaUnknown
})
const paddingLabel = computed(() => new Intl.NumberFormat(htmlLang.value, { style: 'percent' }).format(options.padding / 100))
const safeDiameter = `${2 * MASKABLE_SAFE_RADIUS * 100}%`

async function selectImage(files: File[]) {
  const hadSource = Boolean(source.value)
  if (await select(files) && !hadSource) {
    await nextTick()
    replaceButton.value?.focus()
  }
}

function replaceImage() {
  picker.value?.querySelector<HTMLButtonElement>('button')?.click()
}

async function clearImage() {
  clear()
  await nextTick()
  picker.value?.querySelector<HTMLButtonElement>('button')?.focus()
}

function zoomOriginal(event: MouseEvent) {
  (event.currentTarget as HTMLElement).focus()
  originalOpen.value = true
}
</script>

<template>
  <ToolsTransformToolPage
    data-agent-tool="favicon-generator" v-bind="workspaceBinding"
    :title="guide.heading" :description="tool.description" :category-name="category.name" category-path="/image-tools"
  >
    <div v-show="!source" ref="picker" class="favicon-entry">
      <FilePicker
        :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
        :accept="FAVICON_ACCEPT" :max-file-size="FAVICON_MAX_BYTES" :primary-text="copy.pick" :detail-text="copy.formats"
        :trust-text="copy.privacy" @select="selectImage" @invalid="invalidSelection"
      />
    </div>

    <div v-if="reading" class="favicon-read-status">
      <p role="status">{{ t('common.readingImage') }}</p>
      <button data-agent-id="cancel" type="button" class="tool-page-button tool-page-button-quiet" @click="cancelReading">{{ t('common.cancel') }}</button>
    </div>
    <p v-if="readError" class="tool-page-error" role="alert">{{ copy.errors[readError] }}</p>

    <div v-if="source" class="favicon-workspace">
      <section class="favicon-previews" aria-labelledby="favicon-preview-title">
        <h2 id="favicon-preview-title">{{ t('common.preview') }}</h2>
        <div class="favicon-original">
          <h3>{{ copy.original }}</h3>
          <button data-agent-id="preview-source" type="button" class="favicon-stage" :aria-label="copy.zoom" @click="zoomOriginal">
            <ImageLoader :src="original[0]!.src" :alt="copy.original" />
          </button>
          <div class="tool-page-file-row">
            <h3 :title="source.file.name" data-favicon-filename>{{ source.file.name }}</h3>
            <button ref="replaceButton" data-agent-id="replace" type="button" class="tool-page-button tool-page-button-quiet tool-page-file-action" @click="replaceImage">
              {{ t('common.replaceImage') }}
            </button>
          </div>
          <p class="tool-page-file-meta" data-favicon-source-meta>{{ source.width }} × {{ source.height }} · {{ fileSize }} · {{ alpha }}</p>
          <p v-if="lowResolution" class="favicon-notice" role="status">{{ copy.smallImage }}</p>
          <button data-agent-id="reset" type="button" class="tool-page-button tool-page-button-quiet favicon-clear" @click="clearImage">
            <UIcon name="i-lucide-x" aria-hidden="true" />{{ t('common.clear') }}
          </button>
        </div>

        <div v-if="preview" data-agent-id="preview" class="favicon-results">
          <div>
            <h3>{{ copy.tab }}</h3>
            <div class="favicon-tab-bar" :style="{ borderTopColor: manifestOptions.themeColor }">
              <div class="favicon-tab">
                <img :src="preview.urls['favicon-16x16.png']" :alt="copy.tabIcon" width="16" height="16" data-favicon-preview="favicon-16x16.png">
                <span :title="siteName">{{ siteName }}</span>
                <UIcon name="i-lucide-x" aria-hidden="true" />
              </div>
            </div>
          </div>
          <div class="favicon-device-icons">
            <figure>
              <div class="favicon-icon favicon-apple">
                <img :src="preview.urls['apple-touch-icon.png']" alt="" data-favicon-preview="apple-touch-icon.png">
              </div>
              <figcaption>{{ copy.apple }}</figcaption>
            </figure>
            <figure>
              <div class="favicon-icon">
                <img :src="preview.urls['android-chrome-192x192.png']" alt="" data-favicon-preview="android-chrome-192x192.png">
              </div>
              <figcaption>{{ copy.android }}</figcaption>
            </figure>
            <figure>
              <div class="favicon-icon favicon-mask" :class="{ 'favicon-mask-rounded': roundMask }">
                <img :src="preview.urls['android-chrome-maskable-512x512.png']" alt="" data-favicon-preview="android-chrome-maskable-512x512.png">
                <span class="favicon-safe-circle" :style="{ width: safeDiameter, height: safeDiameter }" aria-hidden="true" />
              </div>
              <figcaption>{{ copy.maskable }}</figcaption>
            </figure>
          </div>
          <p class="favicon-muted favicon-app-name">{{ shortName }}</p>
          <label class="favicon-mask-toggle">
            <input v-model="roundMask" data-agent-id="round-mask" type="checkbox">
            {{ copy.simulateMask }}
          </label>
          <p class="favicon-muted">{{ copy.maskGuide }}</p>
        </div>
      </section>

      <section class="favicon-settings" aria-labelledby="favicon-settings-title">
        <h2 id="favicon-settings-title">{{ copy.settings }}</h2>
        <fieldset>
          <legend class="sr-only">{{ copy.imageSettings }}</legend>
          <fieldset class="favicon-choice">
            <legend>{{ copy.fit }}</legend>
            <div class="tool-page-segments">
              <label data-agent-id="fit-contain" class="tool-page-segment">
                <input v-model="options.fit" data-agent-id="option-contain" type="radio" name="favicon-fit" value="contain"><span>{{ copy.contain }}</span>
              </label>
              <label data-agent-id="fit-cover" class="tool-page-segment">
                <input v-model="options.fit" data-agent-id="option-cover" type="radio" name="favicon-fit" value="cover"><span>{{ copy.cover }}</span>
              </label>
            </div>
            <p class="favicon-muted">{{ options.fit === 'cover' ? copy.coverHelp : copy.containHelp }}</p>
          </fieldset>
          <div class="favicon-field">
            <label for="favicon-padding">{{ copy.padding }} <output for="favicon-padding">{{ paddingLabel }}</output></label>
            <input id="favicon-padding" v-model.number="options.padding" data-agent-id="padding" type="range" :min="FAVICON_PADDING.min" :max="FAVICON_PADDING.max" :step="FAVICON_PADDING.step">
          </div>
          <fieldset class="favicon-choice">
            <legend>{{ copy.background }}</legend>
            <div class="tool-page-segments">
              <label data-agent-id="background-transparent" class="tool-page-segment">
                <input v-model="options.background" data-agent-id="option-transparent" type="radio" name="favicon-background" value="transparent"><span>{{ copy.transparent }}</span>
              </label>
              <label data-agent-id="background-solid" class="tool-page-segment">
                <input v-model="options.background" data-agent-id="option-solid" type="radio" name="favicon-background" value="solid"><span>{{ copy.solid }}</span>
              </label>
            </div>
            <p v-if="options.background === 'transparent'" class="favicon-muted">{{ copy.opaqueFallback }}</p>
          </fieldset>
          <label v-if="options.background === 'solid'" class="favicon-color">
            {{ copy.backgroundColor }}
            <input v-model="options.color" data-agent-id="color" type="color">
          </label>
        </fieldset>

        <fieldset class="favicon-manifest">
          <legend>{{ copy.manifestTitle }}</legend>
          <label class="favicon-field">
            {{ copy.websiteName }}
            <input v-model="manifestOptions.name" data-agent-id="name" type="text" :maxlength="FAVICON_NAME_LIMITS.name" :placeholder="copy.defaultName">
          </label>
          <label class="favicon-field">
            {{ copy.shortName }}
            <input v-model="manifestOptions.shortName" data-agent-id="short-name" type="text" :maxlength="FAVICON_NAME_LIMITS.shortName" :placeholder="copy.defaultShortName">
          </label>
          <label class="favicon-color">{{ copy.themeColor }}<input v-model="manifestOptions.themeColor" data-agent-id="theme-color" type="color"></label>
          <label class="favicon-color">{{ copy.manifestBackground }}<input v-model="manifestOptions.backgroundColor" data-agent-id="background-color" type="color"></label>
        </fieldset>

        <section :data-agent-id="state === 'completed' ? 'result' : undefined" v-bind="resultBinding" class="favicon-export" aria-labelledby="favicon-export-title">
          <h3 id="favicon-export-title">{{ copy.export }}</h3>
          <p class="favicon-muted" role="status" data-favicon-status>{{ exporting ? copy.packing : rendering ? copy.rendering : ready ? copy.ready : '' }}</p>
          <p v-if="renderError || actionError" class="tool-page-error" role="alert">{{ copy.errors[(renderError || actionError)!] }}</p>
          <button v-if="renderError" data-agent-id="retry" class="tool-page-button tool-page-button-quiet" type="button" @click="retryPreview">{{ t('common.tryAgain') }}</button>
          <button data-agent-id="download-zip" v-bind="exported?.outcome === 'zip' ? resultBinding : {}" type="button" class="tool-page-button tool-page-button-primary favicon-download" :disabled="!canExport || exporting" @click="downloadZip">
            <UIcon name="i-lucide-download" aria-hidden="true" />{{ copy.downloadZip }}
          </button>
          <div class="favicon-export-actions">
            <button data-agent-id="download-ico" v-bind="exported?.outcome === 'ico' ? resultBinding : {}" type="button" class="tool-page-button" :disabled="!canExport" @click="downloadPart('ico')">{{ copy.downloadIco }}</button>
            <button v-if="!isAgentMode" type="button" class="tool-page-button" :disabled="!ready" @click="copyCode('html')">{{ copy.copyHtml }}</button>
            <button data-agent-id="download-html" v-bind="exported?.outcome === 'html' ? resultBinding : {}" type="button" class="tool-page-button" :disabled="!canExport" @click="downloadPart('html')">{{ copy.downloadHtml }}</button>
            <button v-if="!isAgentMode" type="button" class="tool-page-button" :disabled="!ready" @click="copyCode('manifest')">{{ copy.copyManifest }}</button>
          </div>
          <details v-if="preview" class="favicon-code" :open="actionError === 'clipboard' || undefined">
            <summary>{{ copy.viewCode }}</summary>
            <label class="favicon-field">{{ copy.htmlCode }}<textarea readonly :value="html" rows="5" spellcheck="false" /></label>
            <label class="favicon-field">{{ copy.manifestTitle }}<textarea readonly :value="manifest" rows="5" spellcheck="false" /></label>
          </details>
        </section>
      </section>
    </div>

    <ImagePreviewer v-model:open="originalOpen" :items="original" />
    <ToolStory v-if="!isAgentMode" :story="tool.story" />
    <ToolsFacts v-if="!isAgentMode" :id="id" :omit="['how']" />
    <div v-if="!isAgentMode" class="favicon-guide">
      <section>
        <h2>{{ guide.howTitle }}</h2>
        <ol><li v-for="step in guide.steps" :key="step">{{ step }}</li></ol>
        <p>{{ guide.install }}</p>
      </section>
      <section><h2>{{ guide.sizesTitle }}</h2><p>{{ guide.sizes }}</p></section>
      <section><h2>{{ guide.formatsTitle }}</h2><p>{{ guide.formats }}</p></section>
      <section><h2>{{ guide.devicesTitle }}</h2><p>{{ guide.devices }}</p></section>
      <section>
        <h2>{{ guide.faqTitle }}</h2>
        <div v-for="item in guide.faq" :key="item.question">
          <h3>{{ item.question }}</h3><p>{{ item.answer }}</p>
        </div>
      </section>
    </div>
    <ToolsGuide v-if="!isAgentMode" :id="id" :related-title="guide.related" />
  </ToolsTransformToolPage>
</template>

<style scoped>
.favicon-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.favicon-read-status { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.favicon-workspace { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: start; gap: 24px; }
.favicon-workspace > section { min-width: 0; }
.favicon-workspace h2, .favicon-guide h2 { margin: 0 0 12px; font-size: 18px; font-weight: 600; }
.favicon-workspace h3, .favicon-guide h3 { margin: 0 0 8px; font-size: 14px; font-weight: 600; }
.favicon-stage { display: block; width: 100%; height: clamp(160px, 38vw, 248px); padding: 14px; border: 1px solid var(--color-outline-variant); border-radius: 16px; background: #f7f8fa; cursor: zoom-in; overflow: hidden; }
.favicon-stage :deep(.image-loader) { height: 100%; --color-background: #f7f8fa; }
.favicon-original .tool-page-file-row { margin-top: 6px; }
.favicon-original .tool-page-file-row h3 { margin: 0; }
.favicon-original .favicon-notice { margin-top: 6px; color: var(--color-on-surface); }
.favicon-original .favicon-clear { margin-inline-start: -10px; padding-inline: 10px; }
.favicon-results { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; margin-top: 10px; }
.favicon-tab-bar { display: flex; align-items: end; padding: 10px 10px 0; border: 1px solid var(--color-outline-variant); border-top-width: 3px; border-radius: 12px; background: var(--color-surface-container-low); }
.favicon-tab { display: flex; align-items: center; gap: 8px; width: min(100%, 260px); min-width: 0; padding: 8px 10px; border-radius: 8px 8px 0 0; background: white; font-size: 13px; }
.favicon-tab :is(img, .iconify) { flex: 0 0 16px; }
.favicon-tab span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.favicon-device-icons { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; align-items: start; text-align: center; }
.favicon-device-icons figure { min-width: 0; margin: 0; padding: 12px 4px 8px; border: 1px solid var(--color-outline-variant); border-radius: 12px; }
.favicon-device-icons figcaption { margin-top: 7px; font-size: 12px; font-weight: 500; overflow-wrap: anywhere; }
.favicon-icon { position: relative; width: min(56px, 100%); aspect-ratio: 1; margin-inline: auto; background: #f2f3f6; overflow: hidden; }
.favicon-icon img { display: block; width: 100%; height: 100%; }
.favicon-apple { border-radius: 22%; }
.favicon-mask-rounded { border-radius: 50%; }
.favicon-safe-circle { position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%); border: 1px dashed white; border-radius: 50%; box-shadow: 0 0 0 1px rgb(0 0 0 / 54%); pointer-events: none; }
.favicon-app-name { text-align: center; overflow-wrap: anywhere; }
.favicon-mask-toggle { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; font-size: 13px; }
.favicon-mask-toggle input { accent-color: var(--color-primary-container); }
.favicon-settings { --transform-preview-border: var(--color-outline-variant); --transform-preview-background: var(--color-surface-container-low); padding: 18px; border: 1px solid var(--color-outline-variant); border-radius: 16px; background: white; }
.favicon-settings fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.favicon-settings fieldset > legend { margin-bottom: 6px; font-size: 13px; font-weight: 600; }
.favicon-settings > fieldset, .favicon-field, .favicon-export, .favicon-choice { display: grid; gap: 8px; min-width: 0; }
.favicon-choice .tool-page-segments { justify-self: start; }
.favicon-settings > fieldset { gap: 13px; }
.favicon-settings .favicon-manifest, .favicon-export { margin-top: 20px; }
.favicon-settings .favicon-manifest > legend { padding-top: 4px; font-size: 14px; }
.favicon-field, .favicon-color { font-size: 13px; font-weight: 500; }
.favicon-field label { display: flex; justify-content: space-between; gap: 8px; }
.favicon-field :is(input[type="text"], textarea) { width: 100%; min-width: 0; padding: 8px 10px; border: 1px solid var(--color-outline-variant); border-radius: 8px; background: var(--color-surface-container-low); }
.favicon-field input[type="text"] { min-height: 40px; }
.favicon-field textarea { resize: vertical; font-family: ui-monospace, monospace; font-size: 12px; }
.favicon-field input[type="range"] { width: 100%; margin: 0; min-height: 24px; accent-color: var(--color-primary-container); }
.favicon-field output { font-variant-numeric: tabular-nums; }
.favicon-color { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.favicon-color input { flex: 0 0 40px; width: 40px; min-height: 34px; padding: 2px; border: 1px solid var(--color-outline-variant); border-radius: 6px; cursor: pointer; }
.favicon-export h3 { margin: 0; }
.favicon-export .tool-page-error { justify-content: start; margin: 0; text-align: start; }
.favicon-export .favicon-download { width: 100%; }
.favicon-export-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
.favicon-export-actions .tool-page-button { width: 100%; min-width: 0; padding-inline: 6px; border-color: var(--color-outline-variant); background: var(--color-surface-container-low); }
.favicon-muted { overflow-wrap: anywhere; }
.favicon-code > summary { min-height: 36px; padding-top: 6px; cursor: pointer; font-size: 13px; }
.favicon-code > label + label { margin-top: 8px; }
.favicon-guide section { margin-top: 28px; }
.favicon-guide h3 { margin-top: 14px; }
.favicon-guide ol { padding-inline-start: 20px; list-style: decimal; }
.favicon-guide ol + p { margin-top: 10px; }
.favicon-guide li { color: var(--color-secondary); font-size: 13px; line-height: 1.6; }
@media (max-width: 767px) {
  .favicon-workspace { grid-template-columns: minmax(0, 1fr); }
  .favicon-settings { padding: 14px; }
  .favicon-mask-toggle { min-height: 44px; }
}
</style>
