import { describe, expect, it } from 'vitest'
import { canSkipTurn, cleanGuessInput, closestGuess, nearBonus, effectiveWinnerId, euro, lastGuesses, nextTickDelay, TICK_RETRY_MS, verdictLabel } from '@/formats/juste-prix/view-logic'

describe('verdictLabel', () => {
  it('libellés français', () => {
    expect(verdictLabel('plus')).toBe('C\u2019est plus !')
    expect(verdictLabel('moins')).toBe('C\u2019est moins !')
    expect(verdictLabel('exact')).toBe('Exact !')
  })
})

describe('closestGuess', () => {
  const g = (teamId: string, value: number) => ({ teamId, value, verdict: 'plus' as const })
  it('la proposition la plus proche du total, avec l’écart', () => {
    expect(closestGuess([g('a', 500), g('b', 640), g('a', 590)], 600)).toEqual({ guess: g('a', 590), gap: 10 })
  })
  it('à égalité, la première proposée', () => {
    expect(closestGuess([g('a', 590), g('b', 610)], 600)?.guess.teamId).toBe('a')
  })
  it('aucune proposition', () => {
    expect(closestGuess([], 600)).toBeNull()
  })
})

describe('nearBonus', () => {
  it('2 points à moins de 1 %, 1 point à moins de 5 %, rien au-delà', () => {
    expect(nearBonus(5, 1000)).toBe(2)
    expect(nearBonus(10, 1000)).toBe(1) // 1 % pile : plus « moins de 1 % »
    expect(nearBonus(49, 1000)).toBe(1)
    expect(nearBonus(50, 1000)).toBe(0)
    expect(nearBonus(0, 0)).toBe(0)
  })
})

describe('euro', () => {
  it('sépare les milliers', () => {
    expect(euro(5678).replace(/\s/g, ' ')).toBe('5 678 €')
  })
})

describe('lastGuesses', () => {
  const h = [1, 2, 3, 4, 5, 6, 7].map((value) => ({ teamId: 't', value, verdict: 'plus' as const }))
  it('garde les 5 dernières, la plus récente d\u2019abord', () => {
    expect(lastGuesses(h, 5).map((g) => g.value)).toEqual([7, 6, 5, 4, 3])
  })
  it('historique court', () => {
    expect(lastGuesses(h.slice(0, 2), 5)).toHaveLength(2)
  })
})

describe('nextTickDelay', () => {
  it('rien sans échéance', () => {
    expect(nextTickDelay(null, 1000, null)).toBeNull()
  })
  it('attend l\u2019échéance (avec une petite marge)', () => {
    const d = nextTickDelay(10_000, 4_000, null)!
    expect(d).toBeGreaterThanOrEqual(6000)
    expect(d).toBeLessThan(6500)
  })
  it('appelle tout de suite une fois l\u2019échéance passée', () => {
    expect(nextTickDelay(10_000, 10_000, null)).toBe(0)
    expect(nextTickDelay(10_000, 12_000, null)).toBe(0)
  })
  it('réessaie toutes les 2 s', () => {
    expect(nextTickDelay(10_000, 11_000, 10_500)).toBe(TICK_RETRY_MS - 500)
    expect(nextTickDelay(10_000, 13_000, 10_500)).toBe(0)
  })
})

describe('canSkipTurn', () => {
  it('seulement pour une manche tour par tour ouverte', () => {
    expect(canSkipTurn({ status: 'open', turn: { teamId: 'a' } })).toBe(true)
    expect(canSkipTurn({ status: 'closed', turn: { teamId: null } })).toBe(false)
    expect(canSkipTurn({ status: 'open' })).toBe(false)
    expect(canSkipTurn(null)).toBe(false)
  })
})

describe('effectiveWinnerId', () => {
  const exact = { teamId: 'b', value: 5, verdict: 'exact' as const }
  const plus = { teamId: 'a', value: 1, verdict: 'plus' as const }
  it('gagnant serveur prioritaire', () => {
    expect(effectiveWinnerId({ winner: { teamId: 'a' }, turn: { history: [exact] } })).toBe('a')
  })
  it('repli sur la dernière proposition exacte', () => {
    expect(effectiveWinnerId({ winner: null, turn: { history: [plus, exact] } })).toBe('b')
  })
  it('aucun gagnant', () => {
    expect(effectiveWinnerId({ winner: null, turn: { history: [plus] } })).toBeUndefined()
    expect(effectiveWinnerId(null)).toBeUndefined()
  })
})

describe('cleanGuessInput', () => {
  it('retire € et espaces', () => {
    expect(cleanGuessInput('1 234  €')).toBe('1234')
  })
})
