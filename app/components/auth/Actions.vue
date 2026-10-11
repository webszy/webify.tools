<script setup lang="ts">
const configured = useRuntimeConfig().public.clerkConfigured
const { open } = useLoginModal()
const { t } = useI18n()
</script>
<template><ClientOnly v-if="configured"><AuthClerkActions /><template #fallback><NuxtLink to="/login">{{ t('nav.signIn') }}</NuxtLink></template></ClientOnly><UButton v-else @click="open()">{{ t('nav.signIn') }}</UButton></template>
