<script setup lang="ts">
const { title, description, updated, lead, sections } = useLegalDocument('privacy')
usePageSeo({
  title: () => `${title.value} | Webify.tools`,
  description,
})
</script>

<template>
  <LegalPage :title="title" :updated="updated" :lead="lead" :sections="sections" />
</template>
