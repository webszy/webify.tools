<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, unref, watch, type ComputedRef } from 'vue'

const videoFallback = {
  selected: 'Selected video preview',
  unsupported: 'Your browser does not support video playback.',
}
const injectedCopy = inject<ComputedRef<{ video?: Partial<typeof videoFallback> }> | null>('webify-copy', null)
const videoCopy = computed(() => ({ ...videoFallback, ...unref(injectedCopy)?.video }))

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
    :aria-label="videoCopy.selected"
    preload="metadata"
    controls
    muted
    playsinline
  >
    {{ videoCopy.unsupported }}
  </video>
</template>

<style scoped>
.video-source-preview { display: block; width: 100%; height: 100%; object-fit: contain; }
</style>
