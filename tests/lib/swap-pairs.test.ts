import { describe, expect, it } from 'vitest'
import type { RefPerson } from '@/data/reference/types'
import { bankExclusions } from '@/lib/generate/exclusions'
import { seeded } from '@/lib/generate/random'
import { commonsFile, pickSwapPairs } from '@/lib/generate/swap-pairs'
import { tallyThemeStats } from '@/server/atelier'
import { loadReference } from '@/data/reference'

const IMG = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Une_photo_%282025%29.jpg/960px-Une_photo_%282025%29.jpg'
const person = (name: string, category: RefPerson['category'], fame = 50): RefPerson => ({ id: name, name, category, fame, image: IMG })

describe('duos du Swap Face', () => {
  const people = [
    person('Brad Pitt', 'cinema'), person('Jean Dujardin', 'cinema'), person('Omar Sy', 'cinema'), person('Brad Davis', 'cinema'),
    person('Zinédine Zidane', 'sport'), person('Teddy Riner', 'sport'),
    person('Madonna', 'musique'), person('Louis XIV', 'histoire'), person('Mario', 'jeu-video'), person('Sangoku Le Saiyan Rouge', 'manga'),
  ]
  it('deux personnes de la même famille, sans prénom ni nom en commun', () => {
    for (let seed = 1; seed <= 10; seed++) {
      for (const [a, b] of pickSwapPairs(people, { categories: 'all', exclude: new Set() }, seeded(seed))) {
        expect(a.category).toBe(b.category)
        expect(a.first).not.toBe(b.first)
        expect(a.last).not.toBe(b.last)
      }
    }
  })
  it('écarte les noms d’un seul mot, les numéros de règne et les personnages dessinés', () => {
    const names = pickSwapPairs(people, { categories: 'all', exclude: new Set() }, seeded(1)).flat().map((p) => p.name)
    expect(names).not.toContain('Madonna')
    expect(names).not.toContain('Louis XIV')
    expect(names).not.toContain('Mario')
  })
  it('jamais une personne déjà dans un Swap Face de la banque ; la famille filtre', () => {
    const ex = bankExclusions([{ id: 'q', themeId: 't', format: 'swap-face', points: 1, content: { personA: { first: 'Brad', last: 'Pitt' }, personB: { first: 'Omar', last: 'Sy' } } }])
    const out = pickSwapPairs(people, { categories: ['cinema'], exclude: ex.swaps }, seeded(2))
    expect(out.flat().map((p) => p.name).sort()).toEqual(['Brad Davis', 'Jean Dujardin'])
  })
  it('nom de fichier Commons de la photo (pour ouvrir la même photo dans l’éditeur)', () => {
    expect(commonsFile(IMG)).toBe('Une_photo_(2025).jpg')
    expect(commonsFile('https://example.org/x.jpg')).toBeNull()
  })
  it('vraie base : 6 duos par défaut', () => {
    expect(pickSwapPairs(loadReference().people, { categories: 'all', exclude: new Set() }, seeded(3))).toHaveLength(6)
  })
})

describe('compteurs des thèmes', () => {
  it('total, utilisées (dans au moins un quiz) par thème', () => {
    const stats = tallyThemeStats(
      [{ id: 'a', themeId: 't1' }, { id: 'b', themeId: 't1' }, { id: 'c', themeId: 't1' }, { id: 'd', themeId: 't2' }],
      new Set(['b', 'd', 'zz']),
    )
    expect(stats).toEqual({ t1: { total: 3, used: 1 }, t2: { total: 1, used: 1 } })
  })
})
