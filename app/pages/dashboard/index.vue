<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
const { t } = useI18n()
usePageSeo({ title: () => t('auth.dashboard'), robots: 'noindex, nofollow' })
</script>
<template><DashboardOverview /></template>
