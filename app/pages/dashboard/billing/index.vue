<script setup lang="ts">
definePageMeta({ layout: 'dashboard' })
useSeoMeta({ title: 'Billing' })
</script>
<template>
  <div><h1>Billing.</h1><BillingAccount /><BillingPlans />  </div>
</template>
