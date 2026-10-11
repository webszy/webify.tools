<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
const { t } = useI18n()
usePageSeo({ title: () => t('billing.paymentStatus'), robots: 'noindex, nofollow' })
</script>
<template><BillingPaymentStatus /></template>
