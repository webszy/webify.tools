<script setup lang="ts">
// Preserve saved links while the registry uses the canonical tool name.
const { localePath } = useLocaleRoute()
await navigateTo(localePath('/video-tools/video-frame-extractor'), { redirectCode: 301, replace: true })
</script>

<template>
  <div />
</template>
