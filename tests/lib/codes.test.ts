import { describe, it, expect } from 'vitest'
import { generateGameCode, generatePlayerToken, hashToken } from '@/lib/codes'

describe('codes', () => {
  it('generateGameCode: 4 lettres sans I/O', () => {
    for (let i = 0; i < 200; i++) expect(generateGameCode()).toMatch(/^[A-HJ-NP-Z]{4}$/)
  })
  it('generatePlayerToken: >= 43 caractères base64url, distincts', () => {
    const t = generatePlayerToken()
    expect(t.length).toBeGreaterThanOrEqual(43)
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(generatePlayerToken()).not.toBe(t)
  })
  it('hashToken: déterministe, 64 hex', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'))
    expect(hashToken('abc')).toMatch(/^[0-9a-f]{64}$/)
    expect(hashToken('abc')).not.toBe(hashToken('abd'))
  })
})
