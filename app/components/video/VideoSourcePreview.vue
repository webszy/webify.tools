<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps<{ file: File }>()
const video = ref<HTMLVideoElement | null>(null)
const sourceUrl = ref('')

function releaseSource() {
  video.value?.pause()
  video.value?.removeAttribute('src')
  video.value?.load()
  if (sourceUrl.value) URL.revokeObjectURL(sourceUrl.value)
  sourceUrl.value = ''
}

function showSource() {
  releaseSource()
  // This display-only URL is stable across settings changes and extraction reruns.
  // The processor and result images continue to own their separate resources.
  sourceUrl.value = URL.createObjectURL(props.file)
}

onMounted(showSource)
watch(() => props.file, showSource, { flush: 'post' })
onBeforeUnmount(releaseSource)
</script>

<template>
  <video
    ref="video"
    class="video-source-preview"
    :src="sourceUrl || undefined"
    aria-label="Selected video preview"
    preload="metadata"
    controls
    muted
    playsinline
  >
    Your browser does not support video playback.
  </video>
</template>

<style scoped>
.video-source-preview { display: block; width: 100%; height: 100%; object-fit: contain; }
</style>
