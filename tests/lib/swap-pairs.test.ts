import { describe, expect, it } from 'vitest'
import type { RefPerson } from '@/data/reference/types'
import { bankExclusions } from '@/lib/generate/exclusions'
import { seeded } from '@/lib/generate/random'
import { commonsFile, DEAD_VIEWS, pickSwapPairs, swapWeight } from '@/lib/generate/swap-pairs'
import { tallyThemeStats } from '@/server/atelier'
import { loadReference } from '@/data/reference'

const IMG = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Une_photo_%282025%29.jpg/960px-Une_photo_%282025%29.jpg'
const person = (name: string, category: RefPerson['category'], views = 500, dead = false, fr = false): RefPerson =>
  ({ id: name, name, category, fame: 50, views, image: IMG, ...(dead ? { dead: true as const } : {}), ...(fr ? { fr: true as const } : {}) })

describe('duos du Swap Face', () => {
  const people = [
    person('Brad Pitt', 'cinema'), person('Jean Dujardin', 'cinema'), person('Omar Sy', 'cinema'), person('Brad Davis', 'cinema'),
    person('Zinédine Zidane', 'sport'), person('Teddy Riner', 'sport'),
    person('Madonna', 'musique'), person('Louis XIV', 'histoire'), person('Mario', 'jeu-video'), person('Sangoku Le Saiyan Rouge', 'manga'),
  ]
  it('« Toutes » : deux familles différentes (cinéma avec sport…), sans prénom ni nom en commun', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const pairs = pickSwapPairs(people, { categories: 'all', exclude: new Set() }, seeded(seed))
      expect(pairs.length).toBeGreaterThan(0)
      for (const [a, b] of pairs) {
        expect(a.category).not.toBe(b.category)
        expect(a.first).not.toBe(b.first)
        expect(a.last).not.toBe(b.last)
      }
    }
  })
  it('une seule famille choisie : les deux de cette famille', () => {
    for (let seed = 1; seed <= 10; seed++) {
      for (const [a, b] of pickSwapPairs(people, { categories: ['cinema'], exclude: new Set() }, seeded(seed))) {
        expect([a.category, b.category]).toEqual(['cinema', 'cinema'])
      }
    }
  })
  it('« Toutes » sans autre famille disponible : duo de la même famille plutôt que rien', () => {
    const pool = [person('Brad Pitt', 'cinema'), person('Omar Sy', 'cinema')]
    expect(pickSwapPairs(pool, { categories: 'all', exclude: new Set() }, seeded(1))).toHaveLength(1)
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
  it('les vivants passent devant les morts, même un peu plus célèbres', () => {
    const pool = [
      person('Albert Einstein', 'histoire', 70, true), person('Marie Curie', 'histoire', 70, true),
      person('Thomas Pesquet', 'histoire', 50), person('Greta Thunberg', 'histoire', 50),
    ]
    let living = 0
    for (let seed = 1; seed <= 50; seed++) {
      const [[a, b]] = pickSwapPairs(pool, { categories: 'all', exclude: new Set(), count: 1 }, seeded(seed))
      living += [a, b].filter((p) => !p.name.includes('Einstein') && !p.name.includes('Curie')).length
    }
    expect(living / 100).toBeGreaterThan(0.85)
  })
  it('sans vivants dans la famille, les morts restent possibles', () => {
    const pool = [person('Albert Einstein', 'histoire', 70, true), person('Marie Curie', 'histoire', 70, true)]
    expect(pickSwapPairs(pool, { categories: ['histoire'], exclude: new Set() }, seeded(1))).toHaveLength(1)
  })
  it('poids : notoriété en France (visites, plafonnées), bonus français ; un mort très très connu reste possible, les autres non', () => {
    expect(swapWeight({ views: 2200, fr: true })).toBeGreaterThan(swapWeight({ views: 2500 }))
    expect(swapWeight({ views: 40 })).toBeLessThan(swapWeight({ views: 400 }) / 50)
    expect(swapWeight({ views: 40000 })).toBe(swapWeight({ views: 8000 }))
    expect(swapWeight({ views: DEAD_VIEWS + 500, dead: true })).toBeGreaterThan(swapWeight({ views: 100 }))
    expect(swapWeight({ views: 900, dead: true })).toBeLessThan(swapWeight({ views: 5 }))
    expect(swapWeight({})).toBe(0)
  })
  it('vraie base : très majoritairement des vivants, et plus de Français que d’étrangers', () => {
    const ref = loadReference().people
    const byName = new Map(ref.map((p) => [p.name, p]))
    let living = 0
    let french = 0
    let total = 0
    for (let seed = 1; seed <= 30; seed++) {
      for (const p of pickSwapPairs(ref, { categories: 'all', exclude: new Set() }, seeded(seed)).flat()) {
        total++
        if (!byName.get(p.name)?.dead) living++
        if (byName.get(p.name)?.fr) french++
      }
    }
    expect(living / total).toBeGreaterThan(0.9)
    expect(french / total).toBeGreaterThan(0.5)
    expect(french / total).toBeLessThan(0.85)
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
