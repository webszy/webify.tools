<script setup lang="ts">
const configured = useRuntimeConfig().public.clerkConfigured
if (!configured) await navigateTo('/login', { replace: true })
const { t } = useI18n()
const route = useRoute()
const seo = computed(() => route.meta.seo as { title: string, description: string } | undefined)
// The gated page slot mounts on the client, so its SEO must render in the layout.
usePageSeo({
  title: () => `${t(seo.value?.title ?? 'auth.dashboard')} | Webify.tools`,
  description: () => t(seo.value?.description ?? 'auth.dashboardDescription'),
  robots: 'noindex, nofollow',
})
</script>
<template><NuxtLayout name="default"><ClientOnly v-if="configured"><AuthDashboardGate><nav class="nav" :aria-label="t('auth.workspace')"><NuxtLink to="/dashboard">{{ t('auth.overview') }}</NuxtLink><NuxtLink to="/dashboard/billing">{{ t('auth.billing') }}</NuxtLink></nav><div class="mt-8"><slot /></div></AuthDashboardGate><template #fallback><p role="status">{{ t('auth.loadingWorkspace') }}</p></template></ClientOnly></NuxtLayout></template>
