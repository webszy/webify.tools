<script setup lang="ts">
import { useAuth } from '@clerk/nuxt/composables'
const { isLoaded, isSignedIn } = useAuth()
const route = useRoute()
watch([isLoaded, isSignedIn], ([loaded, signedIn]) => {
  if (loaded && !signedIn) void navigateTo({ path: '/login', query: { returnTo: route.path.startsWith('/dashboard/billing') ? '/dashboard/billing' : '/dashboard' } }, { replace: true })
}, { immediate: true })
const { t } = useI18n()
</script>
<template><slot v-if="isLoaded && isSignedIn" /><p v-else role="status">{{ t('auth.loadingWorkspace') }}</p></template>
