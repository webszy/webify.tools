<script setup lang="ts">
import { publishedLegalEmail } from '~/config/legal'
import { siteConfig } from '~/config/siteConfig'

type FaqItem = {
  id: string
  links?: { path: string, label: string }[]
  email?: boolean
}

const { t, locale, localePath } = useI18n()
const sections: { id: string, items: FaqItem[] }[] = [
  { id: 'general', items: [{ id: 'whatIsWebify' }, { id: 'account' }] },
  { id: 'filesPrivacy', items: [
    { id: 'uploads' },
    { id: 'storage', links: [{ path: '/privacy', label: 'privacy' }] },
    { id: 'metadata', links: [
      { path: '/metadata-tools/exif-viewer', label: 'exifViewer' },
      { path: '/privacy-tools/remove-metadata', label: 'removeMetadata' },
    ] },
  ] },
  { id: 'compatibility', items: [{ id: 'browsers' }, { id: 'largeFiles' }, { id: 'mobile' }, { id: 'offline' }] },
  { id: 'toolBehavior', items: [
    { id: 'redactor', links: [{ path: '/privacy-tools/screenshot-redactor', label: 'screenshotRedactor' }] },
    { id: 'formats' },
  ] },
  { id: 'feedback', items: [{ id: 'requestTool', email: true }] },
]
const faqSections = computed(() => sections.map(section => ({
  id: section.id,
  title: t(`faq.${section.id}.title`),
  items: section.items.map(item => ({
    ...item,
    question: t(`faq.${section.id}.${item.id}.question`),
    paragraphs: t(`faq.${section.id}.${item.id}.answer`).split('\n\n'),
  })),
})))
const expandedIds = ref(new Set<string>())
function toggleItem(id: string) {
  if (expandedIds.value.has(id)) expandedIds.value.delete(id)
  else expandedIds.value.add(id)
}
watch(locale, () => { expandedIds.value = new Set() })

const suggestMailto = computed(() => {
  const email = publishedLegalEmail(siteConfig.contact.email)
  return email ? `mailto:${email}` : null
})

usePageSeo({ title: () => t('faq.seoTitle'), description: () => t('faq.seoDescription') })
useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: t('faq.breadcrumb'), path: localePath('/faq') },
])
</script>

<template>
  <article class="faq-page">
    <nav class="faq-breadcrumb" :aria-label="t('common.breadcrumb')">
      <ol>
        <li><NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink></li>
        <li aria-hidden="true">/</li>
        <li aria-current="page">{{ t('faq.breadcrumb') }}</li>
      </ol>
    </nav>
    <ContentPageCard size="reading">
      <header class="faq-header">
        <h1>{{ t('faq.title') }}</h1>
        <p>{{ t('faq.lead') }}</p>
      </header>
      <section v-for="section in faqSections" :key="section.id" class="faq-section" :aria-labelledby="`faq-section-${section.id}`">
        <h2 :id="`faq-section-${section.id}`">{{ section.title }}</h2>
        <div v-for="item in section.items" :key="item.id" class="faq-item">
          <h3>
            <button
              :id="`faq-question-${item.id}`"
              type="button"
              class="faq-question"
              :aria-expanded="expandedIds.has(item.id)"
              :aria-controls="`faq-answer-${item.id}`"
              @click="toggleItem(item.id)"
            >
              <span>{{ item.question }}</span>
              <span class="faq-toggle" aria-hidden="true">{{ expandedIds.has(item.id) ? '−' : '+' }}</span>
            </button>
          </h3>
          <div :id="`faq-answer-${item.id}`" :hidden="!expandedIds.has(item.id)" class="faq-answer">
            <p v-for="(paragraph, index) in item.paragraphs" :key="index">{{ paragraph }}</p>
            <div v-if="item.links?.length || item.email" class="faq-links">
              <NuxtLink v-for="link in item.links" :key="link.path" :to="localePath(link.path)">
                {{ t(`faq.links.${link.label}`) }}<span aria-hidden="true"> →</span>
              </NuxtLink>
              <a v-if="item.email && suggestMailto" :href="suggestMailto">{{ t('faq.links.email') }}<span aria-hidden="true"> →</span></a>
              <span v-else-if="item.email">{{ t('about.suggestPending') }}</span>
            </div>
          </div>
        </div>
      </section>
    </ContentPageCard>
  </article>
</template>

<style scoped>
.faq-page {
  width: min(100%, var(--content-page-reading, 60rem));
  margin-inline: auto;
  overflow-wrap: anywhere;
}

.faq-breadcrumb {
  margin-bottom: 1rem;
  color: var(--color-secondary);
  font-size: 0.75rem;
  line-height: 1.4;
}

.faq-breadcrumb ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.faq-breadcrumb a {
  color: inherit;
  text-decoration: none;
}

.faq-breadcrumb a:hover {
  color: var(--color-primary);
}

.faq-header {
  margin-bottom: 2.5rem;
}

.faq-header h1 {
  margin: 0 0 0.85rem;
  color: var(--color-on-surface);
  font-size: clamp(1.875rem, 1.25rem + 2vw, 2.625rem);
  font-weight: 650;
  letter-spacing: -0.03em;
  line-height: 1.15;
}

.faq-header p {
  margin: 0;
  color: var(--color-secondary);
  font-size: 1.0625rem;
  line-height: 1.6;
}

.faq-section + .faq-section {
  margin-top: 2.5rem;
}

.faq-section h2 {
  margin: 0 0 0.5rem;
  color: var(--color-on-surface);
  font-size: 1.375rem;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.35;
}

.faq-item {
  border-bottom: 1px solid color-mix(in srgb, var(--color-outline-variant) 65%, transparent);
}

.faq-item h3 {
  margin: 0;
}

.faq-question {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  width: 100%;
  min-height: 3.5rem;
  padding: 1rem 0.25rem;
  border: 0;
  border-radius: 0.375rem;
  background: transparent;
  color: var(--color-on-surface);
  text-align: left;
  font: inherit;
  font-size: 1rem;
  font-weight: 500;
  line-height: 1.5;
  cursor: pointer;
}

.faq-question:hover {
  background: color-mix(in srgb, var(--color-surface-container-low) 45%, transparent);
}

.faq-question > span:first-child {
  min-width: 0;
}

.faq-toggle {
  flex: 0 0 1.5rem;
  color: var(--color-secondary);
  text-align: center;
  font-size: 1.375rem;
  font-weight: 400;
  line-height: 1;
}

.faq-answer {
  padding: 0 2.75rem 1.25rem 0.25rem;
  color: #2c3a4e;
  font-size: 1rem;
  line-height: 1.7;
}

.faq-answer p {
  margin: 0;
}

.faq-answer p + p {
  margin-top: 0.8rem;
}

.faq-links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  margin-top: 0.85rem;
  font-size: 0.9375rem;
}

.faq-links a {
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.faq-page :is(a, button):focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 3px;
}

.faq-question:focus-visible {
  outline-offset: -2px;
}

@media (max-width: 639px) {
  .faq-answer {
    padding-right: 0.25rem;
  }
}
</style>
