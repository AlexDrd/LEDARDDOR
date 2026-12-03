import { describe, expect, it } from 'vitest'
import { classifyError, classifyStatus, HttpError } from '@/app/jouer/status'

describe('classifyStatus', () => {
  it('gone pour 400/401/403/404', () => {
    for (const s of [400, 401, 403, 404]) expect(classifyStatus(s)).toBe('gone')
  })
  it('retry pour 5xx et autres', () => {
    for (const s of [429, 500, 502, 503]) expect(classifyStatus(s)).toBe('retry')
  })
  it('erreur réseau => retry', () => {
    expect(classifyError(new TypeError('fetch failed'))).toBe('retry')
    expect(classifyError(new HttpError(404))).toBe('gone')
  })
})
