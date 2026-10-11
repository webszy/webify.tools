<script setup lang="ts">
definePageMeta({ layout: 'default' })
const tool = useLocalizedTool('video-contact-sheet')
usePageSeo({ title: () => tool.value.seoTitle, robots: 'noindex' })
</script>

<template>
  <div />
</template>
