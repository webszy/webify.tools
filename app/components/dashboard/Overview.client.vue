<script setup lang="ts">
import type { MeResponse } from '~~/server/types/api'
const { data, status, error, refresh } = await useFetch<MeResponse>('/api/me', { server: false })
const { t } = useI18n()
</script>
<template><h1>{{ t('billing.yourWorkspace') }}</h1><p v-if="status === 'pending'">{{ t('billing.loadingAccount') }}</p><div v-else-if="error || !data?.success" class="notice"><p>{{ t('billing.accountError') }}</p><UButton @click="refresh()">{{ t('common.tryAgain') }}</UButton></div><div v-else class="grid-cards"><section class="card"><h2>{{ data.data.displayName ? t('billing.welcomeNamed', { name: data.data.displayName }) : t('billing.welcomeGeneric') }}</h2><p>{{ data.data.email }}</p><p>{{ t('billing.workspaceReady') }}</p></section><section class="card"><h2>{{ t('billing.availableCredits') }}</h2><p class="price">{{ data.data.credits }}</p><UButton to="/dashboard/billing">{{ t('billing.manageBilling') }}</UButton></section></div></template>
