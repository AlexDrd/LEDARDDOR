import { describe, expect, it } from 'vitest'
import { COUNTRIES } from '@/lib/countries'
import type { PeopleCategory, RefPerson, RefWord } from '@/data/reference/types'
import { NotEnoughError, seeded, weightedSample } from '@/lib/generate/random'
import { pickCountries } from '@/lib/generate/drapeaux'
import { pickFaces } from '@/lib/generate/faces'
import { pickHarderWords, pickWords } from '@/lib/generate/words'
import { MIN_RATIO, TIGHT_BAND, WIDE_RATIO, pickRanking, replaceInRanking, type Measured } from '@/lib/generate/ranking'
import { pickPairs } from '@/lib/generate/pairs'
import { bankExclusions } from '@/lib/generate/exclusions'
import { pickPrices, searchPrices } from '@/lib/generate/prices'
import { CALC_LEVEL_IDS, calcAt, calcLevelOf, pickCalcs, type CalcLevel } from '@/lib/generate/calculs'
import type { RefPrice } from '@/data/reference/types'
import type { QuestionRow } from '@/server/atelier'

const CATS: PeopleCategory[] = ['cinema', 'musique', 'sport', 'tele', 'manga', 'jeu-video']
const people: RefPerson[] = Array.from({ length: 120 }, (_, i) => ({
  id: `Q${i + 1}`, name: `Personne ${i + 1}`, category: CATS[i % CATS.length], fame: 10 + (i % 7), image: 'https://upload.wikimedia.org/x.jpg',
}))
const words: RefWord[] = Array.from({ length: 100 }, (_, i) => ({ word: `mot${i}`, level: ((i % 5) + 1) as RefWord['level'], def: `déf ${i}` }))
// Valeurs géométriques : rapport 1,1 entre deux voisines.
const measured: Measured[] = Array.from({ length: 80 }, (_, i) => ({
  id: `Q${i}`, name: `Élément ${i}`, value: Math.round(10 * 1.1 ** i * 100) / 100, source: 'https://fr.wikipedia.org/wiki/X', image: 'https://upload.wikimedia.org/x.jpg',
}))

describe('random', () => {
  it('weightedSample favorise les plus connus, sans remise', () => {
    const rand = seeded(42)
    let first = 0
    for (let k = 0; k < 1000; k++) if (weightedSample([{ w: 100 }, { w: 1 }], 1, (x) => x.w, rand)[0].w === 100) first++
    expect(first).toBeGreaterThan(900)
    const all = weightedSample([1, 2, 3], 3, () => 1, rand)
    expect(new Set(all).size).toBe(3)
  })
})

describe('pickCountries', () => {
  it('6 pays distincts, aucun déjà utilisé', () => {
    const used = new Set(['fr', 'de', 'it'])
    const out = pickCountries(used, seeded(1))
    expect(out).toHaveLength(6)
    expect(new Set(out.map((c) => c.code)).size).toBe(6)
    expect(out.some((c) => used.has(c.code))).toBe(false)
  })
  it('banque presque épuisée : erreur claire', () => {
    const used = new Set(COUNTRIES.slice(0, COUNTRIES.length - 5).map((c) => c.code))
    expect(() => pickCountries(used, seeded(1))).toThrow(NotEnoughError)
  })
})

describe('pickFaces', () => {
  it('20 visages distincts, hors exclusions, catégories mélangées', () => {
    const out = pickFaces(people, { categories: 'all', exclude: new Set(['personne 1']) }, seeded(3))
    expect(out).toHaveLength(20)
    expect(new Set(out.map((p) => p.id)).size).toBe(20)
    expect(out.some((p) => p.name === 'Personne 1')).toBe(false)
    const perCat = new Map<string, number>()
    for (const p of out) perCat.set(p.category, (perCat.get(p.category) ?? 0) + 1)
    expect(Math.max(...perCat.values())).toBeLessThanOrEqual(8)
  })
  it('catégories choisies seulement', () => {
    const out = pickFaces(people, { categories: ['sport'], count: 10, exclude: new Set() }, seeded(4))
    expect(out.every((p) => p.category === 'sport')).toBe(true)
  })
  it('« Tout » : un vrai mélange, selon les quotas', () => {
    const out = pickFaces(people, { categories: 'all', exclude: new Set() }, seeded(11))
    const n = (cats: string[]) => out.filter((p) => cats.includes(p.category)).length
    expect(n(['manga', 'jeu-video'])).toBeGreaterThanOrEqual(4)
    expect(n(['musique'])).toBeGreaterThanOrEqual(3)
    expect(n(['sport'])).toBeGreaterThanOrEqual(3)
    expect(n(['tele'])).toBeGreaterThanOrEqual(2)
  })
  it('remplacement en mode « Tout » : comble la famille qui manque dans la grille', () => {
    // Grille complète de 20 (4 perso., 4 cinéma, 3 musique, 3 sport, 2 politique, 2 télé, 1 histoire, 1 aventure) moins un visage.
    const full: PeopleCategory[] = ['manga', 'manga', 'jeu-video', 'jeu-video', 'cinema', 'cinema', 'cinema', 'cinema', 'musique', 'musique', 'musique',
      'sport', 'sport', 'sport', 'politique', 'politique', 'tele', 'tele', 'histoire', 'aventure']
    const without = (c: PeopleCategory) => { const g = [...full]; g.splice(g.indexOf(c), 1); return g }
    for (let s = 0; s < 20; s++) {
      expect(pickFaces(people, { categories: 'all', count: 1, exclude: new Set(), grid: without('manga') }, seeded(s))[0].category).toMatch(/^(manga|jeu-video)$/)
      expect(pickFaces(people, { categories: 'all', count: 1, exclude: new Set(), grid: without('sport') }, seeded(s))[0].category).toBe('sport')
    }
  })
  it('pas assez de visages : erreur', () => {
    expect(() => pickFaces(people, { categories: ['sport'], count: 30, exclude: new Set() }, seeded(4))).toThrow(NotEnoughError)
  })
})

describe('mots', () => {
  it('20 mots, 4 par niveau, du plus simple au plus difficile', () => {
    const out = pickWords(words, { exclude: new Set(['mot0']) }, seeded(5))
    expect(out).toHaveLength(20)
    expect(out.map((w) => w.level)).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5])
    expect(out.some((w) => w.word === 'mot0')).toBe(false)
  })
  it('mots plus difficiles pour départager', () => {
    const out = pickHarderWords(words, { fromLevel: 4, count: 5, exclude: new Set() }, seeded(6))
    expect(out).toHaveLength(5)
    expect(out.every((w) => w.level >= 4)).toBe(true)
    for (let i = 1; i < out.length; i++) expect(out[i].level).toBeGreaterThanOrEqual(out[i - 1].level)
  })
  it('mots ajoutés : strictement plus difficiles quand la base le permet', () => {
    const out = pickHarderWords(words, { fromLevel: 2, count: 5, exclude: new Set() }, seeded(7))
    expect(out.every((w) => w.level >= 3)).toBe(true)
  })
  it('plus de mots difficiles : erreur', () => {
    const exclude = new Set(words.filter((w) => w.level >= 4).map((w) => w.word))
    expect(() => pickHarderWords(words, { fromLevel: 4, count: 5, exclude }, seeded(6))).toThrow(NotEnoughError)
  })
})

describe('classement', () => {
  it('5 éléments triés, chaque valeur au moins MIN_RATIO (×1,1) fois la précédente', () => {
    const out = pickRanking(measured, { exclude: new Set() }, seeded(7))
    expect(out).toHaveLength(5)
    for (let i = 1; i < out.length; i++) expect(out[i].value / out[i - 1].value).toBeGreaterThanOrEqual(MIN_RATIO)
  })
  it('écarts « serrés » : 8 valeurs dans un facteur 4, toujours au moins ×1,1 entre voisines', () => {
    for (let s = 0; s < 20; s++) {
      const out = pickRanking(measured, { count: 8, exclude: new Set(), spread: 'serre' }, seeded(s))
      expect(out[7].value / out[0].value).toBeLessThanOrEqual(TIGHT_BAND)
      for (let i = 1; i < out.length; i++) expect(out[i].value / out[i - 1].value).toBeGreaterThanOrEqual(MIN_RATIO)
    }
  })
  it('écarts « très éloignés » : chaque valeur au moins ×1,6 la précédente', () => {
    for (let s = 0; s < 20; s++) {
      const out = pickRanking(measured, { count: 8, exclude: new Set(), spread: 'large' }, seeded(s))
      for (let i = 1; i < out.length; i++) expect(out[i].value / out[i - 1].value).toBeGreaterThanOrEqual(WIDE_RATIO)
    }
  })
  it('« Surprise » : tantôt serré, tantôt très éloigné', () => {
    const spans = Array.from({ length: 30 }, (_, s) => {
      const out = pickRanking(measured, { count: 8, exclude: new Set() }, seeded(s))
      return out[7].value / out[0].value
    })
    expect(spans.some((x) => x <= TIGHT_BAND)).toBe(true)
    expect(spans.some((x) => x >= WIDE_RATIO ** 7)).toBe(true)
  })
  it('WTF : au plus 3 éléments d’une même famille', () => {
    const kinds = ['animal', 'vehicule', 'objet']
    // Les animaux sont les plus connus : sans plafond, ils rempliraient tout le classement.
    const pool = measured.map((m, i) => ({ ...m, kind: kinds[i % 3], weight: i % 3 === 0 ? 50 : 1 }))
    for (let s = 0; s < 20; s++) {
      const out = pickRanking(pool, { count: 8, exclude: new Set(), maxPerKind: 3 }, seeded(s))
      for (const k of kinds) expect(out.filter((m) => m.kind === k).length).toBeLessThanOrEqual(3)
    }
  })
  it('WTF sans assez de familles : classement quand même', () => {
    expect(pickRanking(measured.map((m) => ({ ...m, kind: 'animal' })), { count: 8, exclude: new Set(), maxPerKind: 3 }, seeded(1))).toHaveLength(8)
  })
  it('Changer : un élément nouveau qui garde l’espacement', () => {
    const current = pickRanking(measured, { exclude: new Set() }, seeded(8))
    const next = replaceInRanking(measured, current, 2, seeded(9))
    expect(current.some((c) => c.id === next.id)).toBe(false)
    for (const [i, c] of current.entries()) {
      if (i === 2) continue
      const r = Math.max(c.value, next.value) / Math.min(c.value, next.value)
      expect(r).toBeGreaterThanOrEqual(MIN_RATIO)
    }
  })
})

describe('comparaison', () => {
  it('5 paires de valeurs proches mais distinctes, sans réutiliser un élément', () => {
    const out = pickPairs(measured, { exclude: new Set() }, seeded(10))
    expect(out).toHaveLength(5)
    const ids = out.flat().map((m) => m.id)
    expect(new Set(ids).size).toBe(10)
    for (const [a, b] of out) {
      const r = Math.max(a.value, b.value) / Math.min(a.value, b.value)
      expect(r).toBeGreaterThanOrEqual(1.1)
      expect(r).toBeLessThanOrEqual(1.5)
    }
  })
})

describe('Juste Prix', () => {
  const THEMES = ['experience', 'service', 'maison', 'mode', 'loisir', 'tech', 'vehicule', 'animal', 'gastronomie', 'insolite'] as const
  const prices: RefPrice[] = Array.from({ length: 40 }, (_, i) => ({ id: `seed:o${i}`, name: `Objet ${i}`, price: i + 1, theme: THEMES[i % 10], source: 'https://fr.wikipedia.org/wiki/X', image: 'https://upload.wikimedia.org/x.jpg' }))
  it('objets de thèmes tous différents, hors exclusions', () => {
    const out = pickPrices(prices, { count: 6, exclude: new Set(['objet 1']) }, seeded(3))
    expect(out).toHaveLength(6)
    expect(new Set(out.map((p) => p.theme)).size).toBe(6)
    expect(out.some((p) => p.name === 'Objet 1')).toBe(false)
  })
  it('base épuisée : erreur', () => {
    expect(() => pickPrices(prices.slice(0, 2), { count: 4, exclude: new Set() }, seeded(3))).toThrow(NotEnoughError)
  })
})

describe('bankExclusions', () => {
  it('déduit pays, visages, mots et éléments déjà utilisés', () => {
    const q = (format: QuestionRow['format'], content: unknown): QuestionRow => ({ id: 'x', themeId: 't', format, content, points: 1 })
    const ex = bankExclusions([
      q('drapeaux', { countryCode: 'fr', country: 'France' }),
      q('duel', { variant: 'visages', faces: [{ name: 'Zinédine Zidane', image: 'a' }] }),
      q('duel', { variant: 'orthographe', words: ['Chrysanthème'] }),
      q('classement', { items: [{ name: 'Lion' }] }),
      q('comparaison', { pairs: [{ a: { name: 'Tour Eiffel' }, b: { name: 'Godzilla' } }] }),
      q('juste-prix', { items: [{ name: 'Tondeuse à gazon' }] }),
    ])
    expect(ex.countries.has('fr')).toBe(true)
    expect(ex.faces.has('zinedine zidane')).toBe(true)
    expect(ex.words.has('chrysantheme')).toBe(true)
    expect(ex.measured.has('lion')).toBe(true)
    expect(ex.measured.has('godzilla')).toBe(true)
    expect(ex.prices.has('tondeuse a gazon')).toBe(true)
  })
})

describe('calcul mental', () => {
  it('20 calculs justes, en crescendo, résultats entre 0 et 5 000', () => {
    for (let s = 0; s < 30; s++) {
      const out = pickCalcs({}, seeded(s))
      expect(out).toHaveLength(20)
      expect(new Set(out.map((c) => c.q)).size).toBe(20)
      const levels = out.map((c) => CALC_LEVEL_IDS.indexOf(calcLevelOf(c.q)!))
      expect(levels.every((l) => l >= 0)).toBe(true)
      for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1])
      for (const c of out) {
        const value = Number(c.a.replace(/\s/g, ''))
        const computed = Function(`return ${c.q.replace(/×/g, '*').replace(/−/g, '-')}`)() as number
        expect(value).toBe(computed)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(5000)
      }
    }
  })
  it('additions « relou » : deux nombres à deux chiffres, avec retenue, total sous 100', () => {
    for (let s = 0; s < 30; s++) {
      for (const c of pickCalcs({ levels: ['additions'], count: 5 }, seeded(s))) {
        const [a, b] = c.q.split(' + ').map(Number)
        expect(a).toBeGreaterThan(10)
        expect(b).toBeGreaterThan(10)
        expect((a % 10) + (b % 10)).toBeGreaterThanOrEqual(10)
        expect(a + b).toBeLessThan(100)
      }
    }
  })
  it('catégories choisies seulement ; Changer reste dans la catégorie', () => {
    const out = pickCalcs({ levels: ['tables', 'experts'], count: 10 }, seeded(4))
    expect(out.every((c) => ['tables', 'experts'].includes(calcLevelOf(c.q)!))).toBe(true)
    const next = calcAt('multiplications', new Set(['47 × 6']), seeded(5))
    expect(calcLevelOf(next.q)).toBe('multiplications')
    expect(calcLevelOf('7 x 8')).toBe('tables')
    expect(calcLevelOf('bonjour')).toBeNull()
  })
})

describe('calcul mental : nombres ronds', () => {
  const roundShare = (levels: CalcLevel[]) => {
    const qs = Array.from({ length: 50 }, (_, s) => pickCalcs({ levels }, seeded(s))).flat()
    const nums = qs.flatMap((c) => c.q.match(/\d+/g)!.map(Number)).filter((x) => x >= 10)
    return nums.filter((x) => x % 10 === 0).length / nums.length
  }
  it('jamais dans les catégories simples', () => {
    expect(roundShare(['additions', 'soustractions', 'tables', 'multiplications'])).toBe(0)
  })
  it('de temps en temps dans les plus complexes (20 × 13 + 37), sans en abuser', () => {
    const share = roundShare(['grands', 'mixtes', 'experts'])
    expect(share).toBeGreaterThan(0.02)
    expect(share).toBeLessThan(0.12)
  })
})

describe('recherche Juste Prix', () => {
  const p = (name: string): RefPrice => ({ id: `seed:${name.length}`, name, price: 10, theme: 'luxe', source: 'https://fr.wikipedia.org/wiki/X', image: 'https://upload.wikimedia.org/x.jpg' })
  const base = [p('Montre Rolex Submariner'), p('Rolex Daytona'), p('Yacht de luxe'), p('Kebab'), p('Croisière en yacht')]
  it('tous les mots, sans accents ni casse ; ceux qui commencent par la recherche d’abord', () => {
    expect(searchPrices(base, 'rolex').map((x) => x.name)).toEqual(['Rolex Daytona', 'Montre Rolex Submariner'])
    expect(searchPrices(base, 'CROISIERE yacht').map((x) => x.name)).toEqual(['Croisière en yacht'])
    expect(searchPrices(base, 'licorne')).toEqual([])
    expect(searchPrices(base, '   ')).toEqual([])
  })
})
