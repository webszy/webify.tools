import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  BILLING_RETURN_TO,
  resolveSafeReturnTo,
} from './safe-return-to.ts'

describe('resolveSafeReturnTo', () => {
  it('accepts only the exact Billing allowlist path', () => {
    assert.equal(resolveSafeReturnTo(BILLING_RETURN_TO), BILLING_RETURN_TO)
  })

  it('rejects external, protocol-relative, backslash, malformed, and other paths', () => {
    const rejected = [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '/%2f%2fevil.example',
      '/dashboard',
      '/dashboard/billing/extra',
      '/dashboard/billing?x=1',
      '/dashboard/billing#frag',
      'dashboard/billing',
      '',
      '   ',
      null,
      undefined,
      42,
      '/login',
    ]

    for (const value of rejected) {
      assert.equal(resolveSafeReturnTo(value), '/dashboard')
    }
  })

  it('uses a custom fallback when provided', () => {
    assert.equal(resolveSafeReturnTo('/evil', '/home'), '/home')
  })
})
