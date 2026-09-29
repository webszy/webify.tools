<script setup lang="ts">
import type { MeResponse } from '~~/server/types/api'
const { data, status, error, refresh } = await useFetch<MeResponse>('/api/me', { server: false })
</script>
<template><h1>Your workspace.</h1><p v-if="status === 'pending'">Loading your account…</p><div v-else-if="error || !data?.success" class="notice"><p>We couldn’t load your account.</p><UButton @click="refresh()">Try again</UButton></div><div v-else class="grid-cards"><section class="card"><h2>Welcome, {{ data.data.displayName || 'there' }}</h2><p>{{ data.data.email }}</p><p>Your workspace is ready.</p></section><section class="card"><h2>Available credits</h2><p class="price">{{ data.data.credits }}</p><UButton to="/dashboard/billing">Manage billing</UButton></section></div></template>
