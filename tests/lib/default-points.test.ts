import { describe, expect, it } from 'vitest'
import { defaultPoints } from '@/lib/default-points'

describe('points proposés à la création', () => {
  it('Duel Visages : 3 points', () => expect(defaultPoints('duel', { variant: 'visages' })).toBe(3))
  it('autres duels : 1 point', () => {
    expect(defaultPoints('duel', { variant: 'orthographe' })).toBe(1)
    expect(defaultPoints('duel', { variant: 'calcul' })).toBe(1)
  })
  it('drapeaux : selon la difficulté', () => {
    expect(defaultPoints('drapeaux', { countryCode: 'er' })).toBe(2)
    expect(defaultPoints('drapeaux', { countryCode: 'fr' })).toBe(1)
  })
  it('le reste : 1 point', () => expect(defaultPoints('classement', {})).toBe(1))
})
