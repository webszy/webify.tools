<script setup lang="ts">
import ToolStory from '~/components/tools/ToolStory.vue'
import TransformToolLayout from '~/components/tools/TransformToolLayout.vue'
import TransformToolPage from '~/components/tools/TransformToolPage.vue'
import { formatImageBytes } from '~/processing/image-compression/image'

definePageMeta({ layout: 'default' })
const { t } = useI18n()
const tool = useLocalizedTool('remove-metadata')
const category = useCategoryCopy('privacy-tools')
usePageSeo({
  title: () => tool.value.seoTitle,
  description: () => tool.value.seoDescription,
})
const userMessage = useUserMessage()

const {
  workspaceBinding, resultBinding, isAgentMode, current, file, metadata, error, reading,
  previewUrl, previewOpen, previewItems, openPreview, formatLabel, localizedOutputItems, transformStatus,
  outputUrl, outputPreviewOpen, outputMeta, openOutputPreview, outputNotice, outputError, processing,
  selectImage, invalidSelection, replaceImage, submit, cancelTransform, downloadImage,
} = useImageTransformWorkspace(() => ({ kind: 'metadata' }))
</script>

<template>
  <TransformToolPage
    :title="tool.name"
    :description="tool.description"
    :category-name="category.name"
    category-path="/privacy-tools"
  >
    <TransformToolLayout
      agent-regions
      data-agent-tool="remove-metadata"
      v-bind="workspaceBinding"
      :input-label="t('pages.compress.original')"
      :output-label="t('pages.metadata.output')"
      :status="transformStatus"
      :animate-ready="Boolean(file && !error)"
      role="region"
      :aria-label="t('pages.metadata.workspace')"
    >
      <template #input>
        <div v-if="!file" ref="pickerArea" class="tool-page-picker">
          <FilePicker
            :agent-ids="{ input: 'source-file', trigger: 'choose-file' }"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            :primary-text="t('pages.metadata.drop')"
            :multiple="false"
            :local-only="true"
            :paste="!isAgentMode"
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
            <button type="button" data-agent-id="replace" class="tool-page-button tool-page-button-quiet tool-page-file-action" @click="replaceImage">
              <UIcon name="i-lucide-arrow-left-right" aria-hidden="true" />{{ t('common.replaceImage') }}
            </button>
          </div>
          <p v-if="metadata" class="tool-page-file-meta">{{ formatLabel }} <span aria-hidden="true">·</span> {{ metadata.width }} × {{ metadata.height }} <span aria-hidden="true">·</span> {{ formatImageBytes(file.size) }}</p>
        </template>
        <p v-else class="tool-page-file-meta">{{ t('pages.metadata.formats') }}</p>
      </template>
      <template #output>
        <div class="tool-page-stage" :aria-busy="processing">
          <button v-if="outputUrl" data-agent-id="preview" type="button" class="tool-page-zoom" :aria-label="t('common.previewProcessed')" @click="openOutputPreview">
            <ImageLoader :src="outputUrl" :alt="t('common.processedImage')" fit="contain" />
          </button>
          <div v-else class="tool-page-placeholder">
            <UIcon name="i-lucide-image" class="tool-page-placeholder-icon" aria-hidden="true" />
            <p>{{ processing ? t('common.processingImage') : t('pages.metadata.placeholder') }}</p>
          </div>
        </div>
      </template>
      <template #output-meta>
        <p class="tool-page-file-meta" :data-agent-id="current ? 'result' : undefined" v-bind="resultBinding">{{ outputMeta ? userMessage(outputMeta) : t('pages.metadata.waiting') }}</p>
      </template>
      <template #controls>
        <form :aria-label="t('pages.metadata.settings')" @submit.prevent="submit">
          <div class="tool-page-control-bar">
            <fieldset :disabled="!metadata || reading || processing" class="tool-page-settings">
              <legend class="sr-only">{{ t('pages.metadata.legend') }}</legend>
              <div class="tool-page-note">
                <strong><UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ t('pages.metadata.title') }}</strong>
                <p>{{ t('pages.metadata.body') }}</p>
                <p>{{ t('pages.metadata.profiles') }}</p>
              </div>
            </fieldset>
            <div class="tool-page-actions">
              <button data-agent-id="submit" type="submit" class="tool-page-button tool-page-button-primary" :disabled="!metadata || reading || processing">
                <UIcon name="i-lucide-shield-check" aria-hidden="true" />{{ processing ? t('common.processing') : t('pages.metadata.action') }}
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

    <ToolStory v-if="!isAgentMode" :story="tool.story" />
    <ToolsFacts v-if="!isAgentMode" id="remove-metadata" />
    <ToolsGuide v-if="!isAgentMode" id="remove-metadata" />
    <ImagePreviewer v-model:open="previewOpen" :items="previewItems" />
    <ImagePreviewer v-model:open="outputPreviewOpen" :items="localizedOutputItems">
      <template #actions>
        <button
          v-if="current" type="button" data-agent-id="preview-download" v-bind="resultBinding"
          class="tool-page-button tool-page-button-primary" :class="{ 'agent-preview-download': isAgentMode }"
          @click.stop="downloadImage"
        >
          {{ t('common.download') }}
        </button>
      </template>
    </ImagePreviewer>
  </TransformToolPage>
</template>

<style scoped>
/* The portalled preview action otherwise inherits the square icon size. */
.agent-preview-download { min-width: max-content; padding-inline: 14px; }
</style>
