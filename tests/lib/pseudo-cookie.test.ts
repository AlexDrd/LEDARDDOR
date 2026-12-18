import { describe, expect, it } from 'vitest'
import { readPseudo } from '@/lib/pseudo-cookie'

describe('readPseudo', () => {
  it('garde le pseudo, limité à 20 caractères comme au salon', () => {
    expect(readPseudo(' Tonton Gégé ')).toBe('Tonton Gégé')
    expect(readPseudo('x'.repeat(50))).toHaveLength(20)
  })
  it('absent ou vide : rien à proposer', () => {
    expect(readPseudo(undefined)).toBeUndefined()
    expect(readPseudo('   ')).toBeUndefined()
  })
})
