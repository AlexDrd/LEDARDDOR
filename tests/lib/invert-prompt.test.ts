import { describe, expect, it } from 'vitest'
import { invertPrompt } from '@/lib/invert-prompt'

describe('invertPrompt — Classement (consignes générées)', () => {
  it.each([
    ['Du plus bas au plus haut', 'Du plus haut au plus bas'],
    ['Du plus petit au plus grand', 'Du plus grand au plus petit'],
    ['Du plus léger au plus lourd', 'Du plus lourd au plus léger'],
    ['Du plus lent au plus rapide', 'Du plus rapide au plus lent'],
    ['Du plus ancien au plus récent', 'Du plus récent au plus ancien'],
    ['De la plus basse à la plus haute', 'De la plus haute à la plus basse'],
    ['Du moins peuplé au plus peuplé', 'Du plus peuplé au moins peuplé'],
    ['Du moins cher au plus cher', 'Du plus cher au moins cher'],
    ['Du moins profond au plus profond', 'Du plus profond au moins profond'],
    ['De la vie la plus courte à la plus longue (records connus)', 'De la vie la plus longue à la plus courte (records connus)'],
  ])('%s → %s', (from, to) => {
    expect(invertPrompt(from)).toBe(to)
    // Inverser deux fois rend la consigne d'origine.
    expect(invertPrompt(to)).toBe(from)
  })
})

describe('invertPrompt — Comparaison', () => {
  it.each([
    ['Lequel est le plus grand ?', 'Lequel est le plus petit ?'],
    ['Lequel est le plus lourd ?', 'Lequel est le plus léger ?'],
    ['Lequel est le plus rapide ?', 'Lequel est le plus lent ?'],
    ['Lequel est le plus peuplé ?', 'Lequel est le moins peuplé ?'],
    ['Lequel coûte le plus cher ?', 'Lequel coûte le moins cher ?'],
    ['Laquelle est la plus rapide ?', 'Laquelle est la plus lente ?'],
  ])('%s → %s', (from, to) => {
    expect(invertPrompt(from)).toBe(to)
    expect(invertPrompt(to)).toBe(from)
  })

  it('majuscule en début de consigne conservée', () => {
    expect(invertPrompt('Plus grand d’abord')).toBe('Plus petit d’abord')
  })
})

describe('invertPrompt — rien à inverser', () => {
  it('consigne sans « plus » ni « moins » : null (à réécrire à la main)', () => {
    expect(invertPrompt('Classez ces villes')).toBeNull()
    expect(invertPrompt('')).toBeNull()
  })
})
