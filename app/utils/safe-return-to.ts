/**
 * Exact allowlist for post-login return destinations used by Checkout entry.
 * Only `/dashboard/billing` is accepted in this phase; everything else falls back.
 */

export const BILLING_RETURN_TO = '/dashboard/billing' as const

const ALLOWED_RETURN_TO = new Set<string>([BILLING_RETURN_TO])

/**
 * Resolve a framework-parsed `returnTo` query value.
 * Accepts only the exact allowlisted path. Rejects absolute URLs,
 * protocol-relative URLs, backslash-confused values, encoded externals,
 * and any other unapproved path.
 */
export function resolveSafeReturnTo(
  raw: unknown,
  fallback = '/dashboard',
): string {
  if (typeof raw !== 'string') {
    return fallback
  }

  // Reject whitespace, empty, absolute, protocol-relative, backslash, query/hash.
  if (
    raw.length === 0
    || raw !== raw.trim()
    || raw.includes('\\')
    || raw.includes('://')
    || raw.startsWith('//')
    || raw.includes('?')
    || raw.includes('#')
    || !raw.startsWith('/')
    || raw.startsWith('//')
  ) {
    return fallback
  }

  // Normalize trailing slash only for root-style; exact match required.
  if (!ALLOWED_RETURN_TO.has(raw)) {
    return fallback
  }

  return raw
}
