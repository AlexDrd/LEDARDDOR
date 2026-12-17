import { describe, expect, it } from 'vitest'
import { COUNTRIES } from '@/lib/countries'
import { flagLevel, flagPoints, flagPointsOf, levelSpread } from '@/lib/flag-levels'
import { pickCountries } from '@/lib/generate/drapeaux'
import { seeded } from '@/lib/generate/random'

describe('niveaux des drapeaux', () => {
  it('chaque pays de la liste a un niveau, et aucun code inconnu n’est classé', () => {
    expect(COUNTRIES.filter((c) => flagLevel(c.code) === null).map((c) => c.name)).toEqual([])
    expect(flagLevel('')).toBeNull()
    expect(flagLevel('zz')).toBeNull()
  })
  it('exemples : continents, grandes îles sur leur continent, petites îles à part', () => {
    expect([flagLevel('fr'), flagLevel('gb'), flagLevel('is')]).toEqual([1, 1, 1])
    expect([flagLevel('br'), flagLevel('cu'), flagLevel('au')]).toEqual([2, 2, 2])
    expect([flagLevel('jp'), flagLevel('tr'), flagLevel('lk')]).toEqual([3, 3, 3])
    expect([flagLevel('mg'), flagLevel('ng')]).toEqual([4, 4])
    expect([flagLevel('fj'), flagLevel('bb'), flagLevel('km'), flagLevel('mv')]).toEqual([5, 5, 5, 5])
  })
  it('6 drapeaux : étalés du plus facile au plus dur', () => {
    expect(levelSpread(6)).toEqual([1, 1, 2, 3, 4, 5])
    expect(levelSpread(5)).toEqual([1, 2, 3, 4, 5])
  })
  it('pickCountries : un seul niveau si demandé', () => {
    const out = pickCountries(new Set(), seeded(2), 4, 5)
    expect(out.map((c) => flagLevel(c.code))).toEqual([5, 5, 5, 5])
  })
})

describe('points des drapeaux', () => {
  it('2 points : Afrique hors Méditerranée, Moyen-Orient, petites îles', () => {
    expect(['cm', 'er', 'mg', 'bf', 'ls'].map(flagPoints)).toEqual([2, 2, 2, 2, 2])
    expect(['sa', 'ae', 'om', 'qa', 'ye', 'jo'].map(flagPoints)).toEqual([2, 2, 2, 2, 2, 2])
    expect(['pw', 'tv', 'kn', 'mv'].map(flagPoints)).toEqual([2, 2, 2, 2])
  })
  it('1 point : le reste, dont l’Afrique méditerranéenne et les drapeaux célèbres du Proche-Orient', () => {
    expect(['ma', 'dz', 'tn', 'ly', 'eg'].map(flagPoints)).toEqual([1, 1, 1, 1, 1])
    expect(['tr', 'il', 'fr', 'us', 'jp', 'tm', 'bt'].map(flagPoints)).toEqual([1, 1, 1, 1, 1, 1, 1])
    expect(flagPoints('')).toBe(1)
  })
  it('d’après le contenu d’une question', () => {
    expect(flagPointsOf({ countryCode: 'er' })).toBe(2)
    expect(flagPointsOf({ countryCode: 'ie' })).toBe(1)
    expect(flagPointsOf(null)).toBe(1)
  })
})
