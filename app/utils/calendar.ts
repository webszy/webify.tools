export const calendarTimeZone = 'UTC'

const changelogDay = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
})

/** Convert a real instant to the day shown on the public changelog. */
export function changelogDateKey(instant: Date): string {
  const parts = changelogDay.formatToParts(instant)
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${year}-${month}-${day}`
}

export function calendarDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`)
}

export function calendarDateKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

export function isCalendarDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = calendarDate(value)
  return Number.isFinite(date.getTime()) && calendarDateKey(date) === value
}

export function shiftCalendarMonth(month: string, offset: number): string | null {
  const date = calendarDate(`${month}-01`)
  date.setUTCMonth(date.getUTCMonth() + offset)
  const result = calendarDateKey(date)
  return isCalendarDateKey(result) ? result.slice(0, 7) : null
}

export function calendarDays(month: string): (string | null)[] {
  const first = calendarDate(`${month}-01`)
  const last = new Date(first)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  const offset = first.getUTCDay()
  const length = last.getUTCDate()
  return Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1
    return day >= 1 && day <= length ? `${month}-${String(day).padStart(2, '0')}` : null
  })
}

export function resolveCalendarSelection(
  today: string,
  requestedMonth: unknown,
  requestedDate: unknown,
  releaseDates: Iterable<string>,
) {
  const currentMonth = today.slice(0, 7)
  const date = isCalendarDateKey(requestedDate) ? requestedDate : null
  const monthQuery = typeof requestedMonth === 'string' && isCalendarDateKey(`${requestedMonth}-01`)
    ? requestedMonth
    : date?.slice(0, 7)
  const month = monthQuery && monthQuery <= currentMonth ? monthQuery : currentMonth
  if (date?.startsWith(`${month}-`)) return { month, date }

  let latest = ''
  for (const releaseDate of releaseDates) {
    if (releaseDate.startsWith(`${month}-`) && releaseDate > latest) latest = releaseDate
  }
  return { month, date: latest || (month === currentMonth ? today : `${month}-01`) }
}
