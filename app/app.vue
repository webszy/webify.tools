<script setup lang="ts">
const { messages } = useI18n()
provide('webify-copy', computed(() => messages.value.components))
useLocaleHead()
useHead({ titleTemplate: title => title || 'Webify.tools' })
</script>
<template>
  <UApp><NuxtRouteAnnouncer /><AuthLoginModal /><NuxtLayout><NuxtPage /></NuxtLayout></UApp>
</template>
