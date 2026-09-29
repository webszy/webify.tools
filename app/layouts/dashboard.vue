<script setup lang="ts">
const configured = useRuntimeConfig().public.clerkConfigured
if (!configured) await navigateTo('/login', { replace: true })
useSeoMeta({ robots: 'noindex, nofollow' })
</script>
<template><NuxtLayout name="default"><ClientOnly v-if="configured"><AuthDashboardGate><nav class="nav" aria-label="Workspace"><NuxtLink to="/dashboard">Overview</NuxtLink><NuxtLink to="/dashboard/billing">Billing</NuxtLink></nav><div class="mt-8"><slot /></div></AuthDashboardGate><template #fallback><p role="status">Loading your workspace…</p></template></ClientOnly></NuxtLayout></template>
