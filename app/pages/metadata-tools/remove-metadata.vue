<script setup lang="ts">
// The canonical tool lives with Privacy Tools. Keep one route.
const { localePath } = useLocaleRoute()
await navigateTo(localePath('/privacy-tools/remove-metadata'), { redirectCode: 301, replace: true })
</script>

<template>
  <div />
</template>
