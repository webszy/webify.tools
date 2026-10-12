<script setup lang="ts">
import { legalIdentity, publishedLegalEmail, publishedLegalValue } from '~/config/legal'
import { legalBlocks, parseLegalText, type LegalBlock, type LegalSegment } from '~/utils/legal-text'
import type { LegalSection } from '~/composables/useLegalDocument'

const props = defineProps<{
  title: string
  updated: string
  lead: string
  sections: LegalSection[]
}>()

const { t, localePath, unprefixedPath } = useI18n()
const route = useRoute()
useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: props.title, path: route.path },
])
const operatorName = computed(() => publishedLegalValue(legalIdentity.operatorName))
const contactEmail = computed(() => publishedLegalEmail(legalIdentity.contactEmail))
const address = computed(() => publishedLegalValue(legalIdentity.address))
const governingLaw = computed(() => publishedLegalValue(legalIdentity.governingLaw))

function blocks(body: string): LegalBlock[] {
  return legalBlocks(body)
}

function segments(text: string): LegalSegment[] {
  return parseLegalText(text)
}
</script>

<template>
  <article class="legal-page">
    <nav class="legal-breadcrumb" :aria-label="t('common.breadcrumb')">
      <ol>
        <li><NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink></li>
        <li aria-hidden="true">/</li>
        <li aria-current="page">{{ title }}</li>
      </ol>
    </nav>
    <ContentPageCard size="reading">
      <header class="legal-header">
        <h1>{{ title }}</h1>
        <p class="legal-updated">{{ updated }}</p>
        <p class="legal-lead">{{ lead }}</p>
      </header>
      <section v-for="section in sections" :key="section.id" class="legal-section" :aria-labelledby="`legal-${section.id}`">
        <h2 :id="`legal-${section.id}`">{{ section.title }}</h2>
        <template v-for="(block, blockIndex) in blocks(section.body)" :key="`${section.id}-${blockIndex}`">
          <ul v-if="block.type === 'list'">
            <li v-for="(item, itemIndex) in block.items" :key="`${section.id}-${blockIndex}-${itemIndex}`">
              <template v-for="(segment, segmentIndex) in segments(item)" :key="`${section.id}-${blockIndex}-${itemIndex}-${segmentIndex}`">
                <NuxtLink v-if="segment.type === 'internal'" :to="localePath(segment.href)">{{ segment.text }}</NuxtLink>
                <a v-else-if="segment.type === 'external'" :href="segment.href" rel="noopener noreferrer" target="_blank">{{ segment.text }}<span class="sr-only"> {{ t('legal.newTab') }}</span></a>
                <template v-else>{{ segment.text }}</template>
              </template>
            </li>
          </ul>
          <p v-else>
            <template v-for="(segment, segmentIndex) in segments(block.text)" :key="`${section.id}-${blockIndex}-${segmentIndex}`">
              <NuxtLink v-if="segment.type === 'internal'" :to="localePath(segment.href)">{{ segment.text }}</NuxtLink>
              <a v-else-if="segment.type === 'external'" :href="segment.href" rel="noopener noreferrer" target="_blank">{{ segment.text }}<span class="sr-only"> {{ t('legal.newTab') }}</span></a>
              <template v-else>{{ segment.text }}</template>
            </template>
          </p>
        </template>
        <div v-if="section.notes === 'contact'" class="legal-facts">
          <p v-if="contactEmail"><a :href="`mailto:${contactEmail}`" :title="t('legal.contactByEmail')">{{ t('legal.contactByEmail') }}</a></p>
          <p v-else>{{ t('legal.contactUnavailable') }}</p>
          <p v-if="operatorName">{{ t('legal.operatorNamed', { name: operatorName }) }}</p>
          <p v-else>{{ t('legal.operatorUnavailable') }}</p>
          <p v-if="address">{{ address }}</p>
          <p v-else>{{ t('legal.addressUnavailable') }}</p>
        </div>
        <div v-else-if="section.notes === 'governing'" class="legal-facts">
          <p v-if="governingLaw">{{ governingLaw }}</p>
          <p v-else>{{ t('legal.governingUnavailable') }}</p>
        </div>
      </section>
      <nav class="legal-related" :aria-label="t('legal.relatedLabel')">
        <NuxtLink :to="localePath('/privacy')" :aria-current="unprefixedPath === '/privacy' ? 'page' : undefined">{{ t('legal.privacyTitle') }}</NuxtLink>
        <span aria-hidden="true">·</span>
        <NuxtLink :to="localePath('/terms')" :aria-current="unprefixedPath === '/terms' ? 'page' : undefined">{{ t('legal.termsTitle') }}</NuxtLink>
      </nav>
    </ContentPageCard>
  </article>
</template>

<style scoped>
.legal-page {
  --legal-gap: clamp(3rem, 4.5vw, 4.25rem);
  --legal-body: #2c3a4e;
  width: min(100%, var(--content-page-reading, 60rem));
  margin-inline: auto;
  color: var(--legal-body);
  overflow-wrap: break-word;
}

.legal-header {
  margin-bottom: var(--legal-gap);
}

.legal-breadcrumb {
  margin-bottom: 1rem;
  color: #7b8494;
  font-size: 0.75rem;
  line-height: 1.4;
}

.legal-breadcrumb ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.legal-page .legal-breadcrumb a {
  color: inherit;
  text-decoration: none;
}

.legal-breadcrumb a:hover {
  color: var(--color-primary);
}

.legal-breadcrumb [aria-current='page'] {
  color: #8b93a3;
}

.legal-page h1 {
  margin: 0 0 0.85rem;
  color: var(--color-on-surface);
  font-size: clamp(2.25rem, 1.15rem + 2.75vw, 3.5rem);
  font-weight: 650;
  letter-spacing: -0.03em;
  line-height: 1.12;
}

.legal-page .legal-updated {
  margin: 0 0 1rem;
  color: var(--color-secondary);
  font-size: 0.875rem;
  line-height: 1.5;
}

.legal-page .legal-lead {
  margin: 0;
  color: #3d4b60;
  font-size: 1.0625rem;
  line-height: 1.6;
}

.legal-section + .legal-section {
  margin-top: var(--legal-gap);
}

.legal-page h2 {
  margin: 0 0 0.9rem;
  color: var(--color-on-surface);
  font-size: clamp(1.35rem, 1.2rem + 0.35vw, 1.5rem);
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.3;
}

.legal-section p,
.legal-section li {
  margin: 0;
  color: var(--legal-body);
  font-size: 1.125rem;
  line-height: 1.7;
}

.legal-section p + p,
.legal-section ul,
.legal-section .legal-facts {
  margin-top: 1.1rem;
}

.legal-page ul {
  margin-bottom: 0;
  padding-left: 1.35rem;
  list-style: disc;
}

.legal-page li {
  padding-left: 0.2rem;
}

.legal-page li + li {
  margin-top: 0.45rem;
}

.legal-page li::marker {
  color: var(--color-secondary);
}

.legal-page a {
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 0.16em;
}

.legal-facts {
  padding: 1rem 1.15rem;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 72%, transparent);
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-surface-container-low) 50%, var(--color-surface));
}

.legal-facts p {
  font-size: 0.9375rem;
  line-height: 1.55;
}

.legal-facts p + p {
  margin-top: 0.45rem;
}

.legal-related {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 0.65rem;
  align-items: center;
  margin-top: var(--legal-gap);
  color: var(--color-secondary);
  font-size: 0.875rem;
  line-height: 1.5;
}

.legal-related a[aria-current='page'] {
  color: var(--color-on-surface);
  font-weight: 650;
  text-decoration: none;
}
</style>
