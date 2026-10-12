<script setup lang="ts">
definePageMeta({ layout: 'dashboard', seo: { title: 'billing.checkoutCanceled', description: 'billing.checkoutDescription' } })
const { t } = useI18n()
</script>
<template><section class="card"><h1>{{ t('billing.checkoutClosed') }}</h1><p>{{ t('billing.checkoutBody') }}</p><UButton to="/dashboard/billing">{{ t('billing.backToBilling') }}</UButton></section></template>
