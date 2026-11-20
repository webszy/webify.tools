<script setup lang="ts">
import SpriteLightingPreview from '~/components/image/SpriteLightingPreview.vue'
import { useSpriteNormalMap } from '~/composables/useSpriteNormalMap'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { MAX_SPRITE_BYTES, normalSliders } from '~/processing/sprite-normal-map/settings'

definePageMeta({ layout: 'default' })
const id = 'sprite-normal-map-generator'
const { t, messages, htmlLang, localePath } = useI18n()
const tool = useLocalizedTool(id)
const category = useCategoryCopy('image-tools')
const { localizedTools } = useLocalizedTools()
const related = computed(() => localizedTools.value.filter(item => ['crop-image', 'resize-image', 'png-optimizer'].includes(item.id)))
const copy = computed(() => messages.value.pages.spriteNormals)
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })

const { source, output, settings, sheet, frameWidth, frameHeight, reading, generating, error, settingsError,
  select, clear, resetSettings, schedule, download } = useSpriteNormalMap()

const accept = 'image/png,.png'
const picker = useTemplateRef<HTMLElement>('picker')
const replacement = useTemplateRef<HTMLInputElement>('replacement')
const originalStage = useTemplateRef<HTMLElement>('originalStage')
const zoom = ref(0)
const viewport = ref({ width: 1, height: 1 })
const localeNumber = computed(() => new Intl.NumberFormat(htmlLang.value, { maximumFractionDigits: 2 }))
const status = computed(() => {
  if (reading.value) return t('common.readingImage')
  if (generating.value) return copy.value.generating
  if (output.value) return settingsError.value || (error.value && error.value !== 'downloadFailed') ? copy.value.previous : copy.value.generated
  return ''
})

const pixelSize = computed(() => {
  if (!source.value) return { width: 1, height: 1 }
  const { width, height } = source.value
  const fit = Math.min(viewport.value.width / width, viewport.value.height / height)
  const scale = zoom.value || (fit >= 1 ? Math.floor(fit) : fit)
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) }
})
const pixelStyle = computed(() => ({ width: `${pixelSize.value.width}px`, height: `${pixelSize.value.height}px` }))

watch(originalStage, (stage, _, onCleanup) => {
  if (!stage) return
  const observer = new ResizeObserver(([entry]) => {
    if (entry) viewport.value = { width: entry.contentRect.width, height: entry.contentRect.height }
  })
  observer.observe(stage)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })

function selectImage(files: File[]) {
  if (!files[0]) return
  zoom.value = 0
  void select(files[0])
}

function replaceImage(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  selectImage(files)
}

function invalidSelection({ code }: { code: 'type' | 'size' | 'count' }) {
  clear()
  error.value = { type: 'staticPng', size: 'fileTooLarge', count: 'oneFile' }[code]
}

async function removeImage() {
  clear()
  await nextTick()
  picker.value?.querySelector('button')?.focus({ preventScroll: true })
}
</script>

<template>
  <TransformToolPage :title="copy.heading" :description="tool.description" :category-name="category.name" category-path="/image-tools">
    <div v-if="!source" ref="picker" class="sprite-entry">
      <FilePicker
        :accept="accept"
        :max-file-size="MAX_SPRITE_BYTES"
        :primary-text="copy.drop"
        :detail-text="copy.inputHint"
        :trust-text="copy.local"
        @select="selectImage"
        @invalid="invalidSelection"
      />
      <p v-if="error" class="sprite-error" role="alert">{{ t(`pages.spriteNormals.${error}`) }}</p>
    </div>

    <section v-else :aria-label="copy.workspace" class="sprite-editor">
      <div class="sprite-file">
        <div class="sprite-file-info">
          <strong :title="source.file.name">{{ source.file.name }}</strong>
          <span>
            PNG · {{ localeNumber.format(source.width) }} × {{ localeNumber.format(source.height) }} ·
            {{ source.file.size < 1024 ? `${localeNumber.format(source.file.size)} B` : source.file.size < 1024 ** 2
              ? `${localeNumber.format(source.file.size / 1024)} KiB` : `${localeNumber.format(source.file.size / 1024 ** 2)} MiB` }}
          </span>
        </div>
        <div class="sprite-actions">
          <input ref="replacement" hidden type="file" :accept="accept" @change="replaceImage">
          <button type="button" class="tool-page-button tool-page-button-quiet" @click="replacement?.click()">
            {{ t('common.replaceImage') }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" @click="removeImage">
            {{ copy.remove }}
          </button>
        </div>
      </div>

      <div class="sprite-workspace">
        <div class="sprite-previews">
          <label class="sprite-zoom">
            {{ copy.zoom }}
            <select v-model.number="zoom">
              <option :value="0">{{ copy.fit }}</option>
              <option v-for="scale in [1, 2, 4]" :key="scale" :value="scale">
                {{ scale.toLocaleString(htmlLang, { style: 'percent' }) }}
              </option>
            </select>
          </label>
          <section class="sprite-panel">
            <h2>{{ copy.original }}</h2>
            <div ref="originalStage" class="sprite-stage">
              <div class="sprite-pixels" :style="pixelStyle">
                <ImageLoader :src="source.url" :alt="copy.original" />
              </div>
            </div>
          </section>
          <section class="sprite-panel">
            <h2>{{ copy.normal }}</h2>
            <div class="sprite-stage">
              <div v-if="output" class="sprite-pixels" :style="pixelStyle">
                <ImageLoader :src="output.url" :alt="copy.normal" />
              </div>
              <p v-else class="sprite-placeholder">{{ copy.awaitingMap }}</p>
            </div>
          </section>
          <section class="sprite-panel sprite-lighting">
            <h2>{{ copy.lighting }}</h2>
            <div class="sprite-lighting-stage">
              <SpriteLightingPreview
                v-if="output"
                :file="source.file"
                :normal="output.png"
                :directx="output.directx"
                :width="source.width"
                :height="source.height"
                :display-width="pixelSize.width"
                :display-height="pixelSize.height"
              />
              <div v-else class="sprite-stage"><p class="sprite-placeholder">{{ copy.awaitingMap }}</p></div>
            </div>
          </section>
        </div>

        <section class="sprite-settings">
          <h2>{{ copy.settings }}</h2>
          <label v-for="{ key, min, max } in normalSliders" :key="key" class="sprite-control">
            <span>{{ copy[key] }} <span class="sprite-value">{{ localeNumber.format(settings[key]) }}</span></span>
            <input v-model.number="settings[key]" type="range" :min="min" :max="max" step="0.05">
          </label>
          <label class="sprite-control">
            {{ copy.format }}
            <select v-model="settings.directx">
              <option :value="false">OpenGL</option>
              <option :value="true">DirectX</option>
            </select>
          </label>
          <fieldset class="sprite-sheet">
            <legend>
              <label><input v-model="sheet" type="checkbox"> {{ copy.sheet }}</label>
            </legend>
            <div v-if="sheet" class="sprite-frames">
              <label class="sprite-control">
                {{ copy.frameWidth }}
                <input v-model="frameWidth" type="text" inputmode="numeric" :aria-invalid="settingsError === 'frameGrid'">
              </label>
              <label class="sprite-control">
                {{ copy.frameHeight }}
                <input v-model="frameHeight" type="text" inputmode="numeric" :aria-invalid="settingsError === 'frameGrid'">
              </label>
            </div>
          </fieldset>
          <p v-if="settingsError || error" class="sprite-error" role="alert">{{ t(`pages.spriteNormals.${settingsError || error}`) }}</p>
          <button v-if="error && error !== 'downloadFailed' && !settingsError" type="button" class="tool-page-button tool-page-button-quiet" @click="schedule(0)">
            {{ t('common.tryAgain') }}
          </button>
          <button type="button" class="tool-page-button tool-page-button-quiet" @click="resetSettings">{{ copy.reset }}</button>
          <button type="button" class="tool-page-button tool-page-button-primary" :disabled="!output || generating" @click="download('normal.png')">
            <UIcon name="i-lucide-download" aria-hidden="true" />
            {{ output?.color ? copy.downloadAtlas : copy.downloadNormal }}
          </button>
          <template v-if="output?.color">
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="generating" @click="download('color.png')">{{ copy.downloadColor }}</button>
            <button type="button" class="tool-page-button tool-page-button-quiet" :disabled="generating" @click="download('frames.json')">{{ copy.downloadFrames }}</button>
          </template>
          <p class="sprite-local">{{ copy.local }}</p>
        </section>
      </div>
    </section>
    <p class="sprite-status" role="status">{{ status }}</p>

    <ToolsFacts :id="id" />
    <div class="sprite-guide">
      <section>
        <h2>{{ copy.aboutTitle }}</h2>
        <p>{{ copy.about }}</p>
      </section>
      <section>
        <h2>{{ copy.howTitle }}</h2>
        <ol>
          <li v-for="step in copy.steps" :key="step">{{ step }}</li>
        </ol>
      </section>
      <section>
        <h2>{{ copy.enginesTitle }}</h2>
        <p>{{ copy.engines }}</p>
        <p><a href="https://github.com/Hugo-Dz/spritefusion-sprite-normals">{{ copy.credit }}</a></p>
      </section>
      <section>
        <h2>{{ copy.faqTitle }}</h2>
        <details v-for="item in copy.faq" :key="item.question">
          <summary>{{ item.question }}</summary>
          <p>{{ item.answer }}</p>
        </details>
      </section>
      <section>
        <h2>{{ copy.related }}</h2>
        <ul>
          <li v-for="item in related" :key="item.id"><NuxtLink :to="localePath(item.url)">{{ item.name }}</NuxtLink></li>
        </ul>
      </section>
    </div>
  </TransformToolPage>
</template>

<style scoped>
.sprite-entry { width: 100%; max-width: 960px; margin-inline: auto; }
.sprite-editor { display: grid; gap: 16px; min-width: 0; }
.sprite-file, .sprite-actions, .sprite-zoom { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.sprite-file { justify-content: space-between; min-width: 0; }
.sprite-file-info { display: grid; flex: 1 1 200px; min-width: 0; color: var(--color-secondary); font-size: 13px; overflow-wrap: anywhere; }
.sprite-file-info strong { color: var(--color-on-surface); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sprite-workspace { display: grid; grid-template-columns: minmax(0, 1fr) minmax(225px, 30%); gap: 16px; align-items: start; }
.sprite-previews { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.sprite-zoom, .sprite-lighting { grid-column: 1 / -1; }
.sprite-zoom { justify-content: space-between; font-size: 13px; }
.sprite-panel, .sprite-settings { border: 1px solid var(--color-outline-variant); border-radius: 14px; background: var(--color-surface-container-low); min-width: 0; }
.sprite-panel { overflow: hidden; }
.sprite-panel h2, .sprite-settings h2, .sprite-guide h2 { font-size: 16px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.sprite-panel h2 { padding: 10px 12px; }
.sprite-stage, .sprite-lighting-stage {
  --sprite-stage-height: clamp(160px, 27vw, 244px);
  background-color: #eef0f3;
  background-image: conic-gradient(#e0e3e9 25%, transparent 0 50%, #e0e3e9 0 75%, transparent 0);
  background-size: 20px 20px;
}
.sprite-stage { display: flex; height: var(--sprite-stage-height); overflow: auto; }
.sprite-pixels { flex: none; margin: auto; }
.sprite-stage .sprite-placeholder { margin: auto; padding: 12px; text-align: center; }
.sprite-pixels :deep(img) { image-rendering: pixelated; image-orientation: none; animation: none; }
.sprite-settings { display: grid; gap: 12px; padding: 14px; font-size: 13px; overflow-wrap: anywhere; }
.sprite-control { display: grid; min-width: 0; gap: 6px; }
.sprite-control > span { display: flex; justify-content: space-between; gap: 8px; }
.sprite-value { font-variant-numeric: tabular-nums; }
.sprite-control input, .sprite-sheet input { accent-color: var(--color-primary); }
.sprite-control input[type='range'] { width: 100%; min-height: 24px; }
.sprite-control input[type='text'], select {
  min-height: 38px;
  min-width: 0;
  padding: 4px 8px;
  border: 1px solid var(--color-outline-variant);
  border-radius: 8px;
  background: var(--color-background);
  color: var(--color-on-surface);
  max-width: 100%;
}
.sprite-sheet { min-width: 0; }
.sprite-sheet legend label { display: flex; align-items: center; gap: 8px; min-height: 32px; }
.sprite-sheet input[type='checkbox'] { width: 16px; height: 16px; flex: none; }
.sprite-frames { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.sprite-settings .sprite-error, .sprite-entry .sprite-error { color: var(--color-error); }
.sprite-entry .sprite-error, .sprite-status { padding-top: 8px; text-align: center; }
.sprite-status:empty { padding: 0; }
.sprite-local { text-align: center; }
.sprite-guide { display: grid; gap: 20px; margin-top: 24px; color: var(--color-secondary); overflow-wrap: anywhere; }
.sprite-guide h2 { margin-bottom: 8px; color: var(--color-on-surface); }
.sprite-guide ol, .sprite-guide ul { padding-inline-start: 20px; list-style: revert; font-size: 13px; line-height: 1.8; }
.sprite-guide details { padding-block: 8px; border-bottom: 1px solid var(--color-outline-variant); font-size: 14px; }
.sprite-guide summary { cursor: pointer; color: var(--color-on-surface); }
.sprite-guide details p { margin-top: 8px; }
.sprite-guide a { text-decoration: underline; text-underline-offset: 2px; }

@media (max-width: 700px) {
  .sprite-workspace { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 480px) {
  .sprite-previews { grid-template-columns: minmax(0, 1fr); }
}
</style>
