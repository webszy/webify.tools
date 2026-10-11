<script setup lang="ts">
const configured = useRuntimeConfig().public.clerkConfigured
if (!configured) await navigateTo('/login', { replace: true })
useSeoMeta({ robots: 'noindex, nofollow' })
const { t } = useI18n()
</script>
<template><NuxtLayout name="default"><ClientOnly v-if="configured"><AuthDashboardGate><nav class="nav" :aria-label="t('auth.workspace')"><NuxtLink to="/dashboard">{{ t('auth.overview') }}</NuxtLink><NuxtLink to="/dashboard/billing">{{ t('auth.billing') }}</NuxtLink></nav><div class="mt-8"><slot /></div></AuthDashboardGate><template #fallback><p role="status">{{ t('auth.loadingWorkspace') }}</p></template></ClientOnly></NuxtLayout></template>
