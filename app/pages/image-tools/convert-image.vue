<script setup lang="ts">
import TransformToolLayout from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes } from '~/processing/image-compression/image'

definePageMeta({ layout: 'default' })
const { t } = useI18n()
const tool = useLocalizedTool('convert-image')
const category = useCategoryCopy('image-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
const userMessage = useUserMessage()

const outputFormat = ref<'jpeg' | 'png' | 'webp'>('webp')
const {
  workspaceBinding, resultBinding, isAgentMode, current, file, metadata, error, reading,
  previewUrl, previewOpen, previewItems, openPreview, formatLabel, localizedOutputItems, transformStatus,
  outputUrl, outputPreviewOpen, outputMeta, openOutputPreview, outputNotice, outputError, processing,
  selectImage, invalidSelection, replaceImage, submit, cancelTransform, downloadImage,
} = useImageTransformWorkspace(() => ({ kind: 'convert', mimeType: `image/${outputFormat.value}` }))
</script>

<template>
  <TransformToolPage
    :title="tool.name"
    :description="tool.description"
    :category-name="category.name"
    category-path="/image-tools"
  >
    <TransformToolLayout
      agent-regions
      data-agent-tool="convert-image"
      v-bind="workspaceBinding"
      :input-label="t('pages.compress.original')"
      :output-label="t('pages.convert.output')"
      :status="transformStatus"
      :animate-ready="Boolean(file && !error)"
      role="region"
      :aria-label="t('pages.convert.workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            :primary-text="t('pages.convert.drop')"
            :multiple="false"
            :local-only="true"
            :paste="true"
            @select="selectImage"
            @invalid="invalidSelection"
          />
        </div>
        <div v-else class="tool-page-stage" :aria-busy="reading">
          <button v-if="previewUrl" data-agent-id="preview-source" type="button" class="tool-page-zoom" :aria-label="t('common.previewOriginalNamed', { name: file.name })" @click="openPreview">
            <ImageLoader :src="previewUrl" :alt="t('common.originalPreview', { name: file.name })" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder"><p>{{ t('common.readingImage') }}</p></div>
        </div>
      </template>
      <template #input-meta>
        <template v-if="file">
          <div class="tool-page-file-row">
            <h3 :title="file.name">{{ file.name }}</h3>
            <button type="button" class="tool-page-button tool-page-button-quiet tool-page-file-action" data-agent-id="replace" @click="replaceImage">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceImage') }}
            </button>
          </div>
          <p v-if="metadata" class="tool-page-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        </template>
        <p v-else class="tool-page-file-meta">{{ t('pages.convert.formats') }}</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" data-agent-id="preview" type="button" class="tool-page-zoom" :aria-label="t('common.previewProcessed')" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" :alt="t('common.processedImage')" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? t('common.processingImage') : t('pages.convert.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta" :data-agent-id="current ? 'result' : undefined" v-bind="resultBinding">{{ outputMeta ? userMessage(outputMeta) : t('pages.convert.waiting') }}</p>
      </template>
      <template #controls>
        <form :aria-label="t('pages.convert.settings')" @submit.prevent="submit">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="tool-page-settings">
              <legend class="sr-only">{{ t('pages.convert.legend') }}</legend>
              <div class="tool-page-format">
                <span class="tool-page-format-label">{{ t('pages.convert.legend') }}</span>
                <div class="tool-page-segments">
                  <label class="tool-page-segment" data-agent-id="format-jpeg">
                    <input v-model="outputFormat" data-agent-id="option-jpeg" type="radio" name="convert-output-format" value="jpeg">
                    <span>JPG</span>
                  </label>
                  <label class="tool-page-segment" data-agent-id="format-png">
                    <input v-model="outputFormat" data-agent-id="option-png" type="radio" name="convert-output-format" value="png">
                    <span>PNG</span>
                  </label>
                  <label class="tool-page-segment" data-agent-id="format-webp">
                    <input v-model="outputFormat" data-agent-id="option-webp" type="radio" name="convert-output-format" value="webp">
                    <span>WebP</span>
                  </label>
                </div>
              </div>
            </fieldset>
            <div class="tool-page-actions">
              <button data-agent-id="submit" type="submit" class="tool-page-button tool-page-button-primary" :disabled="!metadata || reading || processing">
                <UIcon name="i-lucide-arrow-right-left" aria-hidden="true" />{{ processing ? t('common.processing') : t('pages.convert.action') }}
              </button>
              <button v-if="processing" data-agent-id="cancel" type="button" class="tool-page-button tool-page-button-quiet" @click="cancelTransform">{{ t('common.cancel') }}</button>
              <button v-if="current" data-agent-id="download" v-bind="resultBinding" type="button" class="tool-page-button tool-page-button-quiet" @click="downloadImage">
                <UIcon name="i-lucide-download" aria-hidden="true" />{{ t('common.download') }}
              </button>
            </div>
          </div>
        </form>
        <p v-if="outputNotice" class="tool-page-status" role="status" aria-live="polite">{{ userMessage(outputNotice) }}</p>
        <p v-if="outputError" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(outputError) }}</p>
        <p v-if="error" class="tool-page-error" role="alert"><UIcon name="i-lucide-circle-alert" aria-hidden="true" />{{ userMessage(error) }}</p>
      </template>
    </TransformToolLayout>

    <ToolsFacts v-if="!isAgentMode" id="convert-image" />
    <ToolsGuide v-if="!isAgentMode" id="convert-image" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="localizedOutputItems">
      <template #actions>
        <button v-if="current" type="button" data-agent-id="preview-download" v-bind="resultBinding" class="tool-page-button tool-page-button-primary" @click.stop="downloadImage">{{ t('common.download') }}</button>
      </template>
    </ImagePreviewer>
  </TransformToolPage>
</template>
