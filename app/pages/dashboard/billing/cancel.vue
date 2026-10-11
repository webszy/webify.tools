<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
const { t } = useI18n()
usePageSeo({ title: () => t('billing.checkoutCanceled'), robots: 'noindex, nofollow' })
</script>
<template><section class="card"><h1>{{ t('billing.checkoutClosed') }}</h1><p>{{ t('billing.checkoutBody') }}</p><UButton to="/dashboard/billing">{{ t('billing.backToBilling') }}</UButton></section></template>
