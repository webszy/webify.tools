import { siteConfig } from './siteConfig'

/**
 * Factual identity for the legal pages.
 * TODO(legal): replace a null only with a verified value. Do not invent one.
 * - operatorName: legal entity or operator name
 * - contactEmail: the public address in siteConfig.contact.email
 * - address: business or registered address
 * - governingLaw: governing law and venue, once one is actually chosen
 */
export const legalIdentity = {
  operatorName: null as string | null,
  contactEmail: siteConfig.contact.email,
  address: null as string | null,
  governingLaw: null as string | null,
}

/** Fixed policy date. Change this only when the policy text materially changes. */
export const legalPolicyDate = '2026-10-12'

export function formatLegalDate(htmlLang: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(legalPolicyDate)
  if (!match) throw new Error('Invalid legal policy date')
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return new Intl.DateTimeFormat(htmlLang, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

export function publishedLegalValue(value: string | null): string | null {
  const trimmed = value?.trim() ?? ''
  return trimmed.length > 0 ? trimmed : null
}

export function publishedLegalEmail(value: string | null): string | null {
  const trimmed = publishedLegalValue(value)
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null
  return trimmed
}
