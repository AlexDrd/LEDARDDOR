import { describe, expect, it } from 'vitest'
import { loadReference } from '@/data/reference'
import { MIN_COUNTS, refSchemas, type RefDatasets } from '@/data/reference/types'
import { normalizeAnswer } from '@/lib/matching'

const ref = loadReference()
const keys = Object.keys(refSchemas) as (keyof RefDatasets)[]

describe('base de référence', () => {
  it.each(keys)('%s respecte son schéma', (k) => {
    const r = refSchemas[k].safeParse(ref[k])
    expect(r.success, r.success ? '' : JSON.stringify(r.error.issues.slice(0, 3))).toBe(true)
  })

  it.each(keys)('%s : identifiants et noms uniques', (k) => {
    const rows = ref[k] as { id?: string; name?: string; word?: string; set?: string }[]
    // Records : un même pays figure dans « population » et « superficie » ; unicité par jeu.
    const names = rows.map((r) => `${r.set ?? ''}|${normalizeAnswer(r.name ?? r.word ?? '')}`)
    expect(new Set(names).size).toBe(names.length)
    const ids = rows.map((r) => r.id).filter(Boolean)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.skipIf(process.env.REF_EMPTY === '1').each(keys)('%s atteint sa taille minimale', (k) => {
    expect(ref[k].length).toBeGreaterThanOrEqual(MIN_COUNTS[k])
  })

  it('les schémas refusent les entrées invalides', () => {
    const img = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/X.jpg/800px-X.jpg'
    const src = 'https://fr.wikipedia.org/wiki/Lion'
    expect(refSchemas.animals.safeParse([{ id: 'Q140', name: 'Lion', weightKg: 0, source: src, image: img }]).success).toBe(false)
    expect(refSchemas.animals.safeParse([{ id: 'Q140', name: 'Lion', weightKg: 250, source: src, image: 'http://exemple.com/a.jpg' }]).success).toBe(false)
    expect(refSchemas.animals.safeParse([{ id: 'Q140', name: 'Lion', weightKg: 250, source: src, image: img }]).success).toBe(true)
    expect(refSchemas.words.safeParse([{ word: 'maison', level: 6, def: '' }]).success).toBe(false)
    expect(refSchemas.words.safeParse([{ word: 'a'.repeat(61), level: 1, def: '' }]).success).toBe(false)
    expect(refSchemas.people.safeParse([{ id: 'Q1', name: 'X', category: 'inconnue', fame: 3, image: img }]).success).toBe(false)
  })
})
