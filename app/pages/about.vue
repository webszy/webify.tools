<script setup lang="ts">
import { publishedLegalEmail } from '~/config/legal'
import { publishedProjects, publishedXUrl, siteConfig } from '~/config/siteConfig'

const { t, locale, localePath } = useI18n()
const xUrl = computed(() => publishedXUrl(siteConfig.social.x))
const projects = computed(() => publishedProjects(siteConfig.projects, locale.value))
const suggestMailto = computed(() => {
  const email = publishedLegalEmail(siteConfig.contact.email)
  return email ? `mailto:${email}` : null
})
const strip = computed(() => [
  { id: 'local', title: t('about.stripLocalTitle'), body: t('about.stripLocalBody') },
  { id: 'focused', title: t('about.stripFocusedTitle'), body: t('about.stripFocusedBody') },
  { id: 'independent', title: t('about.stripIndependentTitle'), body: t('about.stripIndependentBody') },
])
const principles = computed(() => [
  { id: 'fast', title: t('about.principleFastTitle'), body: t('about.principleFastBody') },
  { id: 'simple', title: t('about.principleSimpleTitle'), body: t('about.principleSimpleBody') },
  { id: 'local', title: t('about.principleLocalTitle'), body: t('about.principleLocalBody') },
  { id: 'focused', title: t('about.principleFocusedTitle'), body: t('about.principleFocusedBody') },
])

usePageSeo({
  title: () => t('about.seoTitle'),
  description: () => t('about.seoDescription'),
})
useBreadcrumbStructuredData(() => [
  { name: t('common.home'), path: localePath('/') },
  { name: t('about.title'), path: localePath('/about') },
])
</script>

<template>
  <article class="about-page">
    <nav class="about-breadcrumb" :aria-label="t('common.breadcrumb')">
      <ol>
        <li><NuxtLink :to="localePath('/')">{{ t('common.home') }}</NuxtLink></li>
        <li aria-hidden="true">/</li>
        <li aria-current="page">{{ t('about.title') }}</li>
      </ol>
    </nav>
    <ContentPageCard size="wide">
      <header class="about-hero">
        <div class="about-read">
          <h1>{{ t('about.title') }}</h1>
          <p class="about-lead">{{ t('about.lead') }}</p>
          <p>{{ t('about.intro') }}</p>
          <p>{{ t('about.idea') }}</p>
          <p class="about-support">{{ t('about.local') }}</p>
        </div>
        <ul class="about-strip">
          <li v-for="item in strip" :key="item.id">
            <p class="about-strip-title">{{ item.title }}</p>
            <p class="about-strip-body">{{ item.body }}</p>
          </li>
        </ul>
      </header>

      <section class="about-why" aria-labelledby="about-why">
        <div class="about-read">
          <h2 id="about-why">{{ t('about.whyTitle') }}</h2>
          <p>{{ t('about.whyBody') }}</p>
        </div>
        <ul class="about-principles">
          <li v-for="item in principles" :key="item.id">
            <h3>{{ item.title }}</h3>
            <p>{{ item.body }}</p>
          </li>
        </ul>
      </section>

      <div class="about-statement">
        <p>{{ t('about.philosophy') }}</p>
      </div>

      <section class="about-maker" aria-labelledby="about-independent">
        <div class="about-maker-story about-read">
          <h2 id="about-independent">{{ t('about.independentTitle') }}</h2>
          <p>{{ t('about.independentLead', { name: siteConfig.maker.name }) }}</p>
          <p>{{ t('about.independentPersonal') }}</p>
          <p>{{ t('about.independentGoal') }}</p>
        </div>
        <div class="about-maker-side">
          <aside class="about-panel">
            <h3>{{ siteConfig.maker.name }}</h3>
            <p class="about-panel-role">{{ t('about.makerRole') }}</p>
            <p class="about-panel-place">{{ t('about.makerLocation') }}</p>
            <p class="about-panel-note">{{ t('about.makerNote') }}</p>
            <p class="about-panel-kicker">{{ t('about.followTitle') }}</p>
            <a v-if="xUrl" class="about-x" :href="xUrl" rel="noopener noreferrer" target="_blank">
              {{ t('about.followCta', { name: siteConfig.maker.name }) }}<span aria-hidden="true"> →</span>
              <span class="sr-only"> {{ t('legal.newTab') }}</span>
            </a>
            <p v-else class="about-panel-pending">
              <span>{{ t('about.followCta', { name: siteConfig.maker.name }) }}</span>
              <span>{{ t('about.followPending') }}</span>
            </p>
          </aside>
          <section v-if="projects.length" class="about-projects" aria-labelledby="about-more">
            <h3 id="about-more">{{ t('about.moreFromWalter') }}</h3>
            <ul>
              <li v-for="project in projects" :key="project.id">
                <a class="about-project-link" :href="project.url" rel="noopener noreferrer" target="_blank">
                  <span class="about-project-name">
                    {{ project.name }}
                    <span class="sr-only"> {{ t('legal.newTab') }}</span>
                  </span>
                  <UIcon class="about-project-icon" name="i-lucide-arrow-up-right" size="16" aria-hidden="true" />
                  <span class="about-project-description">{{ project.description }}</span>
                </a>
              </li>
            </ul>
          </section>
        </div>
      </section>

      <section id="suggest" class="about-idea" aria-labelledby="about-suggest">
        <div class="about-idea-banner">
          <div class="about-idea-lead">
            <UIcon class="about-idea-icon" name="i-lucide-lightbulb" size="32" aria-hidden="true" />
            <div>
              <h2 id="about-suggest">{{ t('about.suggestTitle') }}</h2>
              <p>{{ t('about.suggestBody') }}</p>
            </div>
          </div>
          <a v-if="suggestMailto" class="about-idea-button" :href="suggestMailto">
            {{ t('about.suggestCta') }}<span aria-hidden="true"> →</span>
          </a>
          <p v-else class="about-idea-pending">
            <span class="about-idea-button">{{ t('about.suggestCta') }}<span aria-hidden="true"> →</span></span>
            <span class="about-idea-note">{{ t('about.suggestPending') }}</span>
          </p>
        </div>
      </section>
    </ContentPageCard>
  </article>
</template>

<style scoped>
.about-page {
  --about-gap: clamp(4.75rem, 6.5vw, 6.5rem);
  --about-body: #2c3a4e;
  width: min(100%, var(--content-page-wide, 73.75rem));
  margin-inline: auto;
  color: var(--about-body);
  overflow-wrap: break-word;
}

.about-read {
  max-width: 52.5rem;
}

.about-breadcrumb {
  margin-bottom: 1rem;
  color: #7b8494;
  font-size: 0.75rem;
  line-height: 1.4;
}

.about-breadcrumb ol {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.about-breadcrumb a {
  color: inherit;
  text-decoration: none;
}

.about-breadcrumb a:hover {
  color: var(--color-primary);
}

.about-breadcrumb [aria-current='page'] {
  color: #8b93a3;
}

.about-page h1 {
  margin: 0 0 0.85rem;
  color: var(--color-on-surface);
  font-size: clamp(2.25rem, 1.15rem + 2.75vw, 3.5rem);
  font-weight: 650;
  letter-spacing: -0.03em;
  line-height: 1.12;
}

.about-read .about-lead {
  margin: 0 0 1.5rem;
  color: #3d4b60;
  font-size: clamp(1.25rem, 1.05rem + 0.7vw, 1.5625rem);
  font-weight: 500;
  letter-spacing: -0.015em;
  line-height: 1.4;
}

.about-read p,
.about-maker-story p {
  margin: 0;
  color: var(--about-body);
  font-size: 1.125rem;
  line-height: 1.7;
}

.about-read p + p,
.about-maker-story p + p {
  margin-top: 1.35rem;
}

.about-read .about-support {
  margin-top: 1.6rem;
  color: var(--color-secondary);
  font-size: 0.9375rem;
  line-height: 1.6;
}

.about-strip {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
  margin: 2rem 0 0;
  padding: 1.05rem 0;
  list-style: none;
  border-top: 1px solid color-mix(in srgb, var(--color-outline-variant) 65%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--color-outline-variant) 65%, transparent);
}

.about-strip-title,
.about-strip-body {
  margin: 0;
}

.about-strip-title {
  color: var(--color-on-surface);
  font-size: 0.9375rem;
  font-weight: 650;
  line-height: 1.4;
}

.about-strip-body {
  margin-top: 0.2rem;
  color: var(--color-secondary);
  font-size: 0.875rem;
  line-height: 1.45;
}

.about-why,
.about-statement,
.about-maker,
.about-idea {
  margin-top: var(--about-gap);
}

.about-read h2,
.about-maker-story h2 {
  margin: 0 0 1.35rem;
  color: var(--color-on-surface);
  font-size: clamp(1.625rem, 1.35rem + 0.55vw, 1.875rem);
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.about-principles {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1px;
  margin: 1.75rem 0 0;
  padding: 0;
  overflow: hidden;
  list-style: none;
  border-radius: 20px;
  background: color-mix(in srgb, var(--color-outline-variant) 72%, transparent);
}

.about-principles li {
  min-width: 0;
  padding: 1.25rem 1.35rem 1.35rem;
  background: color-mix(in srgb, var(--color-surface-container-low) 48%, var(--color-surface));
}

.about-principles h3 {
  margin: 0 0 0.35rem;
  color: var(--color-on-surface);
  font-size: 1.0625rem;
  font-weight: 650;
  letter-spacing: -0.015em;
  line-height: 1.35;
}

.about-principles p {
  margin: 0;
  color: var(--about-body);
  font-size: 0.9375rem;
  line-height: 1.55;
}

.about-statement {
  padding: clamp(1.5rem, 3vw, 2.25rem) clamp(1.35rem, 3vw, 2.5rem);
  border-radius: 22px;
  background: color-mix(in srgb, var(--color-primary-container) 7%, var(--color-surface-container-low));
}

.about-statement p {
  max-width: 40rem;
  margin: 0;
  color: var(--color-on-surface);
  font-size: clamp(1.25rem, 1.08rem + 0.45vw, 1.5rem);
  font-weight: 550;
  letter-spacing: -0.02em;
  line-height: 1.45;
  white-space: pre-line;
}

.about-maker {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
  align-items: start;
}

.about-maker-side {
  display: flex;
  flex-direction: column;
  gap: 1.125rem;
  min-width: 0;
}

.about-panel {
  min-width: 0;
  padding: 1.35rem 1.4rem 1.3rem;
  border: 1px solid color-mix(in srgb, var(--color-outline-variant) 78%, transparent);
  border-radius: 20px;
  background: color-mix(in srgb, var(--color-surface-container-low) 72%, white);
  box-shadow: 0 1px 2px rgb(11 28 48 / 5%);
}

.about-panel h3 {
  margin: 0;
  color: var(--color-on-surface);
  font-size: 1.35rem;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.3;
}

.about-panel-role,
.about-panel-place,
.about-panel-note,
.about-panel-kicker,
.about-panel-pending {
  margin: 0;
}

.about-panel-role,
.about-panel-place {
  color: var(--color-secondary);
  font-size: 0.9375rem;
  line-height: 1.45;
}

.about-panel-role {
  margin-top: 0.35rem;
}

.about-panel-note {
  margin-top: 1.1rem;
  color: var(--about-body);
  font-size: 0.9375rem;
  line-height: 1.55;
}

.about-panel-kicker {
  margin-top: 1.15rem;
  color: var(--color-on-surface);
  font-size: 0.8125rem;
  font-weight: 650;
  line-height: 1.4;
}

.about-x {
  display: inline-flex;
  align-items: baseline;
  margin-top: 0.45rem;
  color: var(--color-primary);
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.45;
  text-decoration: none;
}

.about-x:hover {
  text-decoration: underline;
  text-underline-offset: 0.16em;
}

.about-panel-pending {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  margin-top: 0.45rem;
}

.about-panel-pending span:first-child {
  color: var(--color-on-surface);
  font-size: 0.9375rem;
  font-weight: 650;
  line-height: 1.45;
}

.about-panel-pending span:last-child {
  color: var(--color-secondary);
  font-size: 0.8125rem;
  font-weight: 400;
  line-height: 1.45;
}

.about-projects {
  min-width: 0;
  padding: 1.05rem 0.35rem 0.4rem;
  border: 1px solid rgb(15 23 42 / 8%);
  border-radius: 20px;
  background: var(--color-surface-container-lowest);
}

.about-projects h3 {
  margin: 0;
  padding: 0.15rem 0.85rem 0.45rem;
  color: var(--color-on-surface);
  font-size: 0.9375rem;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.35;
}

.about-projects ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.about-projects li + li {
  border-top: 1px solid rgb(15 23 42 / 8%);
}

.about-project-link {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 0.75rem;
  row-gap: 0.2rem;
  align-items: center;
  margin: 0.15rem 0.2rem;
  padding: 0.75rem 0.65rem;
  border-radius: 12px;
  color: inherit;
  text-decoration: none;
}

.about-project-link:hover {
  background: rgb(15 23 42 / 4%);
}

.about-project-link:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.about-project-name {
  grid-column: 1;
  grid-row: 1;
  min-width: 0;
  color: var(--color-on-surface);
  font-size: 0.9375rem;
  font-weight: 650;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.about-project-icon {
  grid-column: 2;
  grid-row: 1;
  color: var(--color-secondary);
  transition: transform 160ms ease, color 160ms ease;
}

.about-project-link:hover .about-project-icon,
.about-project-link:focus-visible .about-project-icon {
  color: var(--color-on-surface);
  transform: translate(1px, -1px);
}

.about-project-description {
  grid-column: 1 / -1;
  grid-row: 2;
  min-width: 0;
  color: var(--color-secondary);
  font-size: 0.8125rem;
  font-weight: 400;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: reduce) {
  .about-project-icon {
    transition: none;
  }
}

.about-idea-banner {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.5rem;
  border-radius: 1rem;
  background: var(--color-surface-container);
  text-align: center;
}

.about-idea-lead {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.about-idea-lead > div {
  min-width: 0;
}

.about-idea-icon {
  flex-shrink: 0;
  color: var(--color-primary);
}

.about-idea h2 {
  margin: 0;
  color: var(--color-on-surface);
  font-size: 16px;
  font-weight: 650;
  letter-spacing: normal;
  line-height: 24px;
}

.about-idea p {
  margin: 0;
  color: var(--color-secondary);
  font-size: 13px;
  line-height: 18px;
}

.about-idea-button {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  width: fit-content;
  padding: 8px 16px;
  border-radius: 8px;
  background: #000;
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
  text-decoration: none;
  box-shadow: 0 1px 2px rgb(0 0 0 / 16%);
}

a.about-idea-button:hover {
  background: #1a1a1a;
}

.about-idea-pending {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.45rem;
  margin: 0;
}

.about-idea-note {
  color: var(--color-secondary);
  font-size: 12px;
  font-weight: 400;
  line-height: 16px;
}

@media (min-width: 640px) {
  .about-principles {
    grid-template-columns: 1fr 1fr;
  }

  .about-idea-banner {
    flex-direction: row;
    text-align: left;
  }

  .about-idea-pending {
    align-items: flex-end;
    text-align: right;
  }
}

@media (min-width: 720px) {
  .about-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem 2rem;
  }
}

@media (min-width: 960px) {
  .about-maker {
    grid-template-columns: minmax(0, 1.86fr) minmax(18rem, 23.75rem);
    gap: 2rem 2.75rem;
  }
}
</style>
