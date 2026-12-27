<script setup lang="ts">
definePageMeta({ layout: 'default' })
// Preserve the initial module inventory until the opt-in offline cache warms.
const { isAgentMode } = useAgentMode()
if (!isAgentMode.value) useHead({ script: [{ key: 'loudness-resource-timing', textContent: 'globalThis.performance?.setResourceTimingBufferSize?.(2000)' }] })
const tool = useLocalizedTool('increase-video-volume')
const category = useCategoryCopy('video-tools')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription })
</script>

<template>
  <ToolsTransformToolPage :title="tool.name" :description="tool.description" :category-name="category.name" category-path="/video-tools">
    <ToolsVideoLoudnessTool mode="increase" />
    <ToolsVideoLoudnessContent v-if="!isAgentMode" id="increase-video-volume" />
  </ToolsTransformToolPage>
</template>
