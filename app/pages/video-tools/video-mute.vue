<script setup lang="ts">
definePageMeta({ layout: 'default' })
const tool = useLocalizedTool('video-mute')
usePageSeo({ title: () => tool.value.seoTitle, robots: 'noindex' })
</script>

<template>
  <div />
</template>
