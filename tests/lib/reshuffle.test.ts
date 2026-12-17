import { describe, expect, it } from 'vitest'
import { reshuffle, seeded } from '@/lib/generate/random'

describe('reshuffle (bouton Mélanger)', () => {
  it('mélange les éléments remplis, garde les vides à la fin', () => {
    const out = reshuffle(['a', 'b', '', 'c', 'd', ''], (x) => x !== '', seeded(1))
    expect(out.slice(4)).toEqual(['', ''])
    expect([...out.slice(0, 4)].sort()).toEqual(['a', 'b', 'c', 'd'])
  })
  it('l’ordre change toujours quand c’est possible', () => {
    for (let s = 1; s <= 50; s++) expect(reshuffle(['a', 'b'], () => true, seeded(s))).toEqual(['b', 'a'])
    // Même un aléa qui rendrait l'ordre identique : on force un changement.
    expect(reshuffle(['a', 'b', 'c'], () => true, () => 0.999)).not.toEqual(['a', 'b', 'c'])
  })
  it('moins de deux éléments remplis : rien ne bouge', () => {
    expect(reshuffle(['a', ''], (x) => x !== '', seeded(3))).toEqual(['a', ''])
  })
})
