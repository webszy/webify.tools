<script setup lang="ts">
definePageMeta({ layout: 'dashboard', seo: { title: 'billing.billingTitle', description: 'billing.billingDescription' } })
const { t } = useI18n()
</script>
<template>
  <div><h1>{{ t('billing.billingHeading') }}</h1><BillingAccount /><BillingPlans />  </div>
</template>
