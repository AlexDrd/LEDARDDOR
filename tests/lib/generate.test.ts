import { describe, expect, it } from 'vitest'
import { COUNTRIES } from '@/lib/countries'
import type { PeopleCategory, RefPerson, RefWord } from '@/data/reference/types'
import { NotEnoughError, seeded, weightedSample } from '@/lib/generate/random'
import { pickCountries } from '@/lib/generate/drapeaux'
import { pickFaces } from '@/lib/generate/faces'
import { pickHarderWords, pickWords } from '@/lib/generate/words'
import { MIN_RATIO, pickRanking, replaceInRanking, type Measured } from '@/lib/generate/ranking'
import { pickPairs } from '@/lib/generate/pairs'
import { bankExclusions } from '@/lib/generate/exclusions'
import { pickPrices } from '@/lib/generate/prices'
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
