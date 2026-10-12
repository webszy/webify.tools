<script setup lang="ts">
definePageMeta({ layout: 'default' })
const tool = useLocalizedTool('video-contact-sheet')
usePageSeo({ title: () => tool.value.seoTitle, description: () => tool.value.seoDescription, robots: 'noindex' })
</script>

<template>
  <div />
</template>
