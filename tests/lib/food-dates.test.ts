import { describe, expect, it } from 'vitest'
import { loadReference } from '@/data/reference'
import { classement, valueUnit, YEAR_UNIT, type ClassementContent } from '@/formats/classement/definition'
import { seeded } from '@/lib/generate/random'
import { pickRanking, replaceInRanking, yearAge, type Measured } from '@/lib/generate/ranking'
import { generateContent, generateOne } from '@/server/generate'

const deps = (seed: number) => ({ questions: [], ref: loadReference(), rand: seeded(seed), copy: async (u: string) => `copie/${u.split('/').pop()}` })

describe('Classement « Nourriture — date de création »', () => {
  it('la base a des aliments datés (années, toutes avec une image)', () => {
    const food = loadReference().records.filter((r) => r.set === 'nourriture')
    expect(food.length).toBeGreaterThanOrEqual(50)
    expect(food.every((f) => Number.isInteger(f.value) && f.value > 1000 && f.value < 2030 && f.image)).toBe(true)
  })
  it.each(['surprise', 'serre', 'large'] as const)('génère 8 éléments du plus ancien au plus récent (%s)', async (spread) => {
    for (let s = 1; s <= 5; s++) {
      const c = await generateContent({ kind: 'classement', set: 'nourriture-dates', spread }, deps(s)) as ClassementContent
      expect(c.unit).toBe(YEAR_UNIT)
      expect(c.items).toHaveLength(8)
      const years = c.items.map((i) => i.value)
      expect(years).toEqual([...years].sort((a, b) => a - b))
      for (let i = 1; i < years.length; i++) expect(yearAge(years[i - 1]) / yearAge(years[i])).toBeGreaterThanOrEqual(1.1)
    }
  })
  it('↻ sur une question rouverte (unité « année ») : une autre date bien écartée', async () => {
    const current = [{ name: 'Croissant', value: 1839 }, { name: 'Coca-Cola', value: 1886 }, { name: 'Nutella', value: 1964 }]
    const item = await generateOne({ kind: 'classement', unit: 'année', current, index: 1 }, deps(4)) as { name: string; value: number }
    expect(['Croissant', 'Coca-Cola', 'Nutella']).not.toContain(item.name)
    for (const v of [1839, 1964]) expect(Math.max(yearAge(v), yearAge(item.value)) / Math.min(yearAge(v), yearAge(item.value))).toBeGreaterThanOrEqual(1.1)
  })
  it('l’unité « année » n’est pas répétée après chaque valeur', () => {
    expect(valueUnit('année')).toBe('')
    expect(valueUnit(' kg ')).toBe('kg')
    const c: ClassementContent = {
      prompt: 'Du plus ancien au plus récent', direction: 'asc', unit: 'année', seconds: 60,
      items: [{ id: 'aaaaaa', name: 'Nutella', value: 1964, image: 'x' }, { id: 'bbbbbb', name: 'Croissant', value: 1839, image: 'y' }],
    } as ClassementContent
    expect(classement.hostView(c).answer).toContain('Croissant — 1839')
    expect(classement.hostView(c).answer).not.toContain('année')
  })
})

describe('écarts par ancienneté', () => {
  const m = (name: string, value: number): Measured => ({ id: name, name, value, source: '', image: '' })
  it('1987 et 1990 sont trop proches ; 1700 et 1990 non', () => {
    const pool = [m('a', 1987), m('b', 1990)]
    expect(() => pickRanking(pool, { count: 2, exclude: new Set(), spread: 'large', scale: yearAge }, seeded(1))).toThrow()
    expect(pickRanking([m('a', 1700), m('b', 1990)], { count: 2, exclude: new Set(), scale: yearAge }, seeded(1)).map((x) => x.value)).toEqual([1700, 1990])
    expect(replaceInRanking([m('c', 1989), m('d', 1900)], [m('a', 1700), m('b', 1990)], 0, seeded(1), yearAge).name).toBe('d')
  })
})
