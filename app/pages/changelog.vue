<script setup lang="ts">
import { changelogEntries } from '~/data/changelog'
import { tokenRecords } from '~/data/token-usage'
import { calendarDate, calendarDays, calendarTimeZone, changelogDateKey, resolveCalendarSelection, shiftCalendarMonth } from '~/utils/calendar'
import { formatCompactTokens, summarizeChangelog } from '~/utils/changelog'

const route = useRoute()
const { t, tp, htmlLang, localePath } = useI18n()
const today = useState('changelog-today', () => changelogDateKey(new Date()))
onMounted(() => { today.value = changelogDateKey(new Date()) })

const summary = summarizeChangelog(changelogEntries, tokenRecords)
const releaseDates = [...summary.days.keys()].sort()
const selection = computed(() => resolveCalendarSelection(today.value, route.query.month, route.query.date, releaseDates))
const monthHeading = computed(() => new Intl.DateTimeFormat(htmlLang.value, {
  month: 'long', year: 'numeric', timeZone: calendarTimeZone,
}).format(calendarDate(`${selection.value.month}-01`)))
const dateFormatter = computed(() => new Intl.DateTimeFormat(htmlLang.value, {
  dateStyle: 'full', timeZone: calendarTimeZone,
}))
const numberFormatter = computed(() => new Intl.NumberFormat(htmlLang.value))
const weekdays = computed(() => {
  const short = new Intl.DateTimeFormat(htmlLang.value, { weekday: 'short', timeZone: calendarTimeZone })
  const long = new Intl.DateTimeFormat(htmlLang.value, { weekday: 'long', timeZone: calendarTimeZone })
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.UTC(2024, 0, 7 + index))
    return { short: short.format(date), long: long.format(date) }
  })
})

const previousMonth = computed(() => shiftCalendarMonth(selection.value.month, -1))
const nextMonth = computed(() => selection.value.month < today.value.slice(0, 7)
  ? shiftCalendarMonth(selection.value.month, 1)
  : null)
const displayDate = computed(() => dateFormatter.value.format(calendarDate(selection.value.date)))
const selectedDay = computed(() => summary.days.get(selection.value.date))
const releaseLinks = computed(() => [
  { label: 'previousRelease', date: releaseDates.findLast(date => date < selection.value.date) },
  { label: 'nextRelease', date: releaseDates.find(date => date > selection.value.date) },
].filter(link => link.date !== undefined))
const dailyStats = computed(() => {
  const totals = selectedDay.value?.totals
  return [
    { label: 'totalTokens', value: totals?.total ?? null },
    { label: 'inputTokens', value: totals?.input ?? null },
    { label: 'outputTokens', value: totals?.output ?? null },
    { label: 'cachedTokens', value: totals?.cached ?? null },
  ]
})
const cells = computed(() => calendarDays(selection.value.month).map((date) => {
  if (!date) return null
  const day = summary.days.get(date)
  const updates = day ? tp('changelog.updatesCount', day.entries.length) : ''
  const tokens = day?.totals?.total
  const tokenLabel = tokens === undefined ? '' : tp('changelog.tokenCount', tokens, { value: formatCompactTokens(tokens) })
  const label = [dateFormatter.value.format(calendarDate(date)), updates, tokenLabel, day?.incomplete ? t('changelog.incomplete') : '']
    .filter(Boolean).join(', ')
  return { date, day, updates, tokenLabel, label }
}))

function monthLocation(month: string) {
  return { path: route.path, query: { ...route.query, month, date: undefined } }
}

function dateLocation(date: string | undefined) {
  return { path: route.path, query: { ...route.query, month: undefined, date } }
}

function selectDate(event: SubmitEvent) {
  const submitter = event.submitter
  if (!(submitter instanceof HTMLButtonElement)) return
  return navigateTo(dateLocation(submitter.value))
}

usePageSeo({ title: () => t('changelog.seoTitle'), description: () => t('changelog.seoDescription') })
</script>

<template>
  <article class="changelog-page">
    <header class="changelog-header">
      <h1 class="font-semibold tracking-tight">{{ t('changelog.title') }}</h1>
      <p class="mt-2 text-body-lg text-on-surface-variant">{{ t('changelog.lead') }}</p>
      <dl class="changelog-summary">
        <div>
          <dt>{{ t('changelog.totalUpdates') }}</dt>
          <dd>{{ numberFormatter.format(summary.totalUpdates) }}</dd>
        </div>
        <div>
          <dt>{{ t('changelog.recordedTokens') }}</dt>
          <dd v-if="summary.totals">{{ formatCompactTokens(summary.totals.total) }} <span v-if="summary.incomplete" class="changelog-note">{{ t('changelog.incomplete') }}</span></dd>
          <dd v-else :aria-label="t('changelog.unavailable')">—</dd>
        </div>
        <div>
          <dt>{{ t('changelog.activeDays') }}</dt>
          <dd>{{ numberFormatter.format(summary.days.size) }}</dd>
        </div>
      </dl>
      <p class="changelog-note">{{ t('changelog.releaseNote') }}</p>
    </header>

    <ContentPageCard size="wide" class="changelog-card">
      <section :aria-label="t('changelog.calendar')">
        <div class="changelog-month">
          <h2 aria-live="polite"><time :datetime="selection.month">{{ monthHeading }}</time></h2>
          <div class="flex items-center gap-2">
            <NuxtLink v-if="previousMonth" class="month-control" :to="monthLocation(previousMonth)" :prefetch="false" :aria-label="t('changelog.previousMonth')">
              <UIcon name="i-lucide-chevron-left" size="18" aria-hidden="true" />
            </NuxtLink>
            <button v-else class="month-control" type="button" :aria-label="t('changelog.previousMonth')" disabled>
              <UIcon name="i-lucide-chevron-left" size="18" aria-hidden="true" />
            </button>
            <NuxtLink v-if="nextMonth" class="month-control" :to="monthLocation(nextMonth)" :prefetch="false" :aria-label="t('changelog.nextMonth')">
              <UIcon name="i-lucide-chevron-right" size="18" aria-hidden="true" />
            </NuxtLink>
            <button v-else class="month-control" type="button" :aria-label="t('changelog.nextMonth')" disabled>
              <UIcon name="i-lucide-chevron-right" size="18" aria-hidden="true" />
            </button>
          </div>
        </div>

        <form method="get" :action="localePath('/changelog')" @submit.prevent="selectDate">
          <div class="calendar-weekdays">
            <abbr v-for="weekday in weekdays" :key="weekday.long" :title="weekday.long">{{ weekday.short }}</abbr>
          </div>
          <div class="calendar-grid">
            <template v-for="(cell, index) in cells" :key="cell?.date ?? `blank-${index}`">
              <button
                v-if="cell"
                class="calendar-day"
                type="submit"
                name="date"
                :value="cell.date"
                :aria-current="cell.date === today ? 'date' : undefined"
                :aria-pressed="cell.date === selection.date"
                :aria-label="cell.label"
                aria-controls="changelog-details"
              >
                <time :datetime="cell.date" class="calendar-number">{{ Number(cell.date.slice(-2)) }}</time>
                <span v-if="cell.day" aria-hidden="true" class="calendar-day-info">
                  <span class="calendar-count">{{ cell.updates }}</span>
                  <span class="calendar-count-short">{{ cell.day.entries.length }}</span>
                  <span class="calendar-token">{{ cell.tokenLabel || '—' }}</span>
                </span>
              </button>
              <span v-else class="calendar-blank" aria-hidden="true" />
            </template>
          </div>
        </form>
      </section>
    </ContentPageCard>

    <ContentPageCard size="wide" class="changelog-card">
      <section id="changelog-details" aria-labelledby="changelog-date">
        <h2 id="changelog-date" aria-live="polite"><time :datetime="selection.date">{{ displayDate }}</time></h2>
        <template v-if="selectedDay">
          <p class="text-body-md text-on-surface-variant">{{ tp('changelog.updatesCount', selectedDay.entries.length) }}</p>
          <dl class="changelog-day-stats">
            <div v-for="stat in dailyStats" :key="stat.label">
              <dt>{{ t(`changelog.${stat.label}`) }}</dt>
              <dd v-if="stat.value !== null">{{ numberFormatter.format(stat.value) }}</dd>
              <dd v-else :aria-label="t('changelog.unavailable')">—</dd>
            </div>
          </dl>
          <p v-if="selectedDay.incomplete" class="changelog-note" data-incomplete>{{ t('changelog.incompleteNote') }}</p>
          <p v-if="selectedDay.unassigned" class="changelog-note">{{ t('changelog.unassignedNote') }}</p>
          <p v-if="selectedDay.hasSharedUsage" class="changelog-note">{{ t('changelog.sharedNote') }}</p>
          <ul class="changelog-entries">
            <li v-for="entry in selectedDay.entries" :key="entry.id" :data-changelog-entry="entry.id">
              <span class="entry-type" :data-type="entry.type">{{ t(`changelog.types.${entry.type}`) }}</span>
              <div class="min-w-0">
                <NuxtLink :to="localePath(entry.url)" class="entry-link">
                  <span>{{ entry.titleKey ? t(entry.titleKey) || entry.title : entry.title }}</span>
                  <UIcon class="shrink-0" name="i-lucide-arrow-up-right" size="16" aria-hidden="true" />
                </NuxtLink>
                <p v-if="entry.description" class="text-body-sm text-on-surface-variant">
                  {{ entry.descriptionKey ? t(entry.descriptionKey) || entry.description : entry.description }}
                </p>
                <dl v-for="record in summary.modelsByEntry.get(entry.id)" :key="record.id" class="entry-model">
                  <div v-if="record.model">
                    <dt>{{ t('changelog.developmentModel') }}</dt>
                    <dd>{{ record.model }}</dd>
                  </div>
                  <div v-if="record.reasoningEffort">
                    <dt>{{ t('changelog.reasoningEffort') }}</dt>
                    <dd>{{ record.reasoningEffort }}</dd>
                  </div>
                </dl>
              </div>
            </li>
          </ul>
        </template>
        <p v-else class="text-body-lg text-on-surface-variant">{{ t('changelog.emptyDay') }}</p>
        <div v-if="releaseLinks.length" class="release-links">
          <NuxtLink v-for="link in releaseLinks" :key="link.label" :to="dateLocation(link.date)" :prefetch="false">
            {{ t(`changelog.${link.label}`) }}
          </NuxtLink>
        </div>
      </section>
    </ContentPageCard>
  </article>
</template>

<style scoped>
.changelog-page { width: min(100%, var(--content-page-wide, 73.75rem)); margin-inline: auto; }
.changelog-header { margin-bottom: clamp(1.5rem, 4vw, 3rem); }
.changelog-header h1 { font-size: clamp(2rem, 5vw, 3.5rem); line-height: 1.1; }
.changelog-summary,
.changelog-day-stats { display: grid; margin-top: 1.25rem; gap: 1px; background: var(--color-outline-variant); border: 1px solid var(--color-outline-variant); border-radius: 1rem; overflow: hidden; }
.changelog-summary { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.changelog-day-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.changelog-summary > div,
.changelog-day-stats > div { padding: clamp(.55rem, 2vw, 1.25rem); background: var(--color-surface-container-lowest); overflow-wrap: anywhere; }
.changelog-summary > div { display: flex; flex-direction: column; justify-content: space-between; }
.changelog-summary dt,
.changelog-day-stats dt { font-size: .8125rem; color: var(--color-on-surface-variant); }
.changelog-summary dd,
.changelog-day-stats dd { margin-top: .35rem; font-weight: 650; font-variant-numeric: tabular-nums; }
.changelog-summary dd { font-size: clamp(1.25rem, 3.5vw, 2rem); line-height: 1.15; }
.changelog-day-stats dd { font-size: 1.125rem; }
.changelog-note { margin-top: .75rem; color: var(--color-on-surface-variant); font-size: .8125rem; line-height: 1.5; }
.changelog-page .changelog-card[data-size] { padding: clamp(.75rem, 3vw, 2.25rem); }
.changelog-card + .changelog-card { margin-top: clamp(1rem, 3vw, 1.5rem); }
.changelog-month { display: flex; align-items: center; justify-content: space-between; gap: .75rem; margin-bottom: 1rem; }
.changelog-card h2 { font-size: clamp(1.125rem, 2.6vw, 1.625rem); font-weight: 650; line-height: 1.25; }
#changelog-date { margin-bottom: .5rem; }
.month-control {
  display: grid;
  place-items: center;
  width: 2.75rem;
  height: 2.75rem;
  border: 1px solid var(--color-outline-variant);
  border-radius: .75rem;
  color: var(--color-on-surface);
}
.month-control:hover:not(:disabled) { background: var(--color-surface-container-low); }
.month-control:disabled { opacity: .45; cursor: default; }
.calendar-weekdays,
.calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
.calendar-weekdays abbr { padding-block: .35rem .65rem; text-align: center; text-decoration: none; font-size: .75rem; color: var(--color-on-surface-variant); }
.calendar-grid {
  --grid-radius: .875rem;
  --cell-radius: calc(var(--grid-radius) - 1px);
  gap: 1px;
  overflow: hidden;
  background: var(--color-outline-variant);
  border: 1px solid var(--color-outline-variant);
  border-radius: var(--grid-radius);
}
/* Follow the grid's inner edge so it doesn't clip the selection ring. */
.calendar-day:first-child { border-top-left-radius: var(--cell-radius); }
.calendar-day:nth-child(7) { border-top-right-radius: var(--cell-radius); }
.calendar-day:nth-last-child(7) { border-bottom-left-radius: var(--cell-radius); }
.calendar-day:last-child { border-bottom-right-radius: var(--cell-radius); }
.calendar-day,
.calendar-blank { min-height: clamp(4rem, 8.5vw, 7rem); background: var(--color-surface-container-lowest); }
.calendar-blank { background: var(--color-surface-container-low); }
.calendar-day { display: flex; flex-direction: column; align-items: flex-start; gap: .35rem; padding: clamp(.25rem, 1.1vw, .75rem); text-align: start; }
.calendar-day:hover { background: var(--color-surface-container-low); }
.calendar-day[aria-pressed='true'] { background: var(--color-primary-fixed); box-shadow: inset 0 0 0 2px var(--color-primary); }
.calendar-day:focus-visible { z-index: 1; outline-offset: -3px; }
.calendar-number { display: grid; place-items: center; min-width: 1.65rem; height: 1.65rem; border-radius: .45rem; font-size: .875rem; font-weight: 600; }
.calendar-day[aria-current='date'] .calendar-number { color: var(--color-on-primary-fixed-variant); background: var(--color-primary-fixed); }
.calendar-day[aria-pressed='true'][aria-current='date'] .calendar-number { color: var(--color-on-primary); background: var(--color-primary); }
.calendar-day-info { display: grid; min-width: 0; gap: .25rem; overflow-wrap: anywhere; }
.calendar-count { color: var(--color-primary); font-size: .8125rem; font-weight: 600; }
.calendar-count-short { display: none; }
.calendar-token { color: var(--color-on-surface-variant); font-size: .6875rem; }
.changelog-entries { display: grid; margin-top: 1.25rem; border-top: 1px solid var(--color-outline-variant); }
.changelog-entries li { display: flex; align-items: center; gap: .75rem; padding-block: .75rem; border-bottom: 1px solid var(--color-outline-variant); }
.entry-type { flex-shrink: 0; padding: .225rem .55rem; border-radius: .5rem; font-size: .75rem; color: var(--color-on-secondary-container); background: var(--color-secondary-container); }
.entry-type[data-type='new'] { color: var(--color-primary); background: var(--color-primary-fixed); }
.entry-link { display: inline-flex; align-items: center; gap: .4rem; min-width: 0; overflow-wrap: anywhere; color: var(--color-on-surface); font-weight: 550; }
.entry-link:hover { color: var(--color-primary); }
.entry-model { display: flex; flex-wrap: wrap; gap: .25rem 1.25rem; margin-top: .5rem; color: var(--color-on-surface-variant); font-size: .8125rem; }
.entry-model > div { display: flex; flex-wrap: wrap; align-items: baseline; gap: .125rem .5rem; }
.entry-model dd { color: var(--color-on-surface); font-family: ui-monospace, monospace; overflow-wrap: anywhere; }
.release-links { display: flex; flex-wrap: wrap; gap: .75rem 1.5rem; margin-top: 1rem; color: var(--color-primary); font-size: .875rem; }
.release-links a:hover { text-decoration: underline; }

@media (max-width: 639px) {
  .changelog-day-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .calendar-day { align-items: center; text-align: center; }
  .calendar-count,
  .calendar-token { display: none; }
  .calendar-count-short { display: block; padding-inline: .375rem; border-radius: .375rem; font-size: .6875rem; font-weight: 600; color: var(--color-primary); background: var(--color-primary-fixed); }
}
</style>
