import { describe, expect, it, vi } from 'vitest'
import type { RefDatasets } from '@/data/reference/types'
import { getFormat } from '@/formats/registry'
import { seeded, ImagesUnavailableError, NotEnoughError } from '@/lib/generate/random'
import { copyImageToMedia } from '@/server/copy-image'
import { createDrapeauxPage, generateContent, generateOne, type GenDeps } from '@/server/generate'
import type { QuestionRow } from '@/server/atelier'

const IMG = 'https://upload.wikimedia.org/x'
const SRC = 'https://fr.wikipedia.org/wiki/X'
const ref: RefDatasets = {
  people: Array.from({ length: 60 }, (_, i) => ({ id: `Q${i}`, name: `Star ${i}`, category: (['cinema', 'sport', 'musique'] as const)[i % 3], fame: 50, image: `${IMG}/p${i}.jpg` })),
  animals: Array.from({ length: 40 }, (_, i) => ({ id: `Q${100 + i}`, name: `Animal ${i}`, weightKg: Math.round(1.3 ** i * 100) / 100, source: SRC, image: `${IMG}/a${i}.jpg` })),
  monuments: Array.from({ length: 30 }, (_, i) => ({ id: `Q${200 + i}`, name: `Monument ${i}`, heightM: 10 + i * 3, country: 'France', fame: 20, source: SRC, image: `${IMG}/m${i}.jpg` })),
  fictional: Array.from({ length: 30 }, (_, i) => ({ id: `seed:f${i}`, name: `Héros ${i}`, heightM: 11 + i * 3, work: 'Œuvre', source: SRC, image: `${IMG}/f${i}.jpg` })),
  words: Array.from({ length: 50 }, (_, i) => ({ word: `mot${i}`, level: ((i % 5) + 1) as 1, def: `déf ${i}` })),
  prices: Array.from({ length: 30 }, (_, i) => ({ id: `seed:o${i}`, name: `Objet ${i}`, price: 10 * (i + 1), theme: (['experience', 'service', 'maison', 'mode', 'loisir', 'tech', 'vehicule', 'animal', 'gastronomie', 'insolite'] as const)[i % 10], source: SRC, image: `${IMG}/o${i}.jpg` })),
  records: [
    ...Array.from({ length: 30 }, (_, i) => ({ id: `seed:v${i}`, set: 'vitesses' as const, name: `Bolide ${i}`, value: Math.round(1.25 ** i * 10), anecdote: `Record ${i}`, source: SRC, image: `${IMG}/v${i}.jpg` })),
    ...Array.from({ length: 30 }, (_, i) => ({ id: `seed:pop${i}`, set: 'pays-population' as const, name: `Pays ${i}`, value: Math.round(1.25 ** i * 1000), fame: 100 + i, source: SRC, image: `${IMG}/pop${i}.jpg` })),
  ],
}
const deps = (over: Partial<GenDeps> = {}): GenDeps => ({
  questions: [], ref, rand: seeded(1), copy: async (url) => `copie/${url.split('/').pop()}`, ...over,
})
const valid = (format: 'duel' | 'classement' | 'comparaison' | 'juste-prix', content: unknown) => getFormat(format).schema.safeParse(content).success

describe('copyImageToMedia', () => {
  it('copie l’image distante dans le stockage', async () => {
    const upload = vi.fn(async () => 'abc.png')
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47])
    const path = await copyImageToMedia('https://upload.wikimedia.org/x.png', { fetchImage: async () => ({ ok: true, bytes: png, type: 'image/png' }), upload })
    expect(path).toBe('abc.png')
    expect(upload).toHaveBeenCalledWith(png, 'image/png', 'png')
  })
  it('échec du téléchargement : erreur', async () => {
    await expect(copyImageToMedia('https://x', { fetchImage: async () => ({ ok: false, error: 'non' }), upload: async () => 'p' })).rejects.toThrow()
  })
})

describe('generateContent', () => {
  it('Mémoire : 20 visages valides, une image en échec remplacée par un autre tirage', async () => {
    const c = await generateContent({ kind: 'visages', categories: 'all' }, deps({
      copy: async (url) => { if (url.endsWith('/p0.jpg') || url.endsWith('/p1.jpg')) throw new Error('404'); return `copie/${url.split('/').pop()}` },
    }))
    expect(valid('duel', c)).toBe(true)
    if (!('variant' in c) || c.variant !== 'visages') throw new Error('variante')
    expect(c.faces).toHaveLength(20)
    expect(c.faces.some((f) => f.name === 'Star 0' || f.name === 'Star 1')).toBe(false)
    expect(c.faces.every((f) => f.image.startsWith('copie/'))).toBe(true)
  })
  it('Orthographe : 20 mots avec définitions, hors banque', async () => {
    const questions: QuestionRow[] = [{ id: 'q', themeId: 't', format: 'duel', content: { variant: 'orthographe', words: ['mot0'] }, points: 1 }]
    const c = await generateContent({ kind: 'orthographe' }, deps({ questions }))
    expect(valid('duel', c)).toBe(true)
    if (!('variant' in c) || c.variant !== 'orthographe') throw new Error('variante')
    expect(c.words).toHaveLength(20)
    expect(c.words).not.toContain('mot0')
    expect(c.defs).toHaveLength(20)
  })
  it('Classement animaux : valide, en kg, sources Wikipédia', async () => {
    const c = await generateContent({ kind: 'classement', set: 'animaux-poids' }, deps())
    expect(valid('classement', c)).toBe(true)
    expect(c).toMatchObject({ unit: 'kg', direction: 'asc', prompt: 'Du plus léger au plus lourd' })
  })
  it('Classement : 8 éléments par défaut (l’écran en affiche 2 colonnes de 4)', async () => {
    const c = await generateContent({ kind: 'classement', set: 'monuments-hauteur' }, deps())
    if (!('items' in c) || !('direction' in c)) throw new Error('format')
    expect(c.items).toHaveLength(8)
  })
  it('Classement de records : anecdote du record conservée, valeurs croissantes', async () => {
    const c = await generateContent({ kind: 'classement', set: 'vitesses' }, deps())
    expect(valid('classement', c)).toBe(true)
    if (!('items' in c) || !('direction' in c)) throw new Error('format')
    const items = c.items as { name: string; value: number; anecdote?: string }[]
    expect(c).toMatchObject({ unit: 'km/h', prompt: 'Du plus lent au plus rapide' })
    expect(items.every((i) => i.name.startsWith('Bolide') && i.anecdote === `Record ${i.name.split(' ')[1]}`)).toBe(true)
    for (let i = 1; i < items.length; i++) expect(items[i].value).toBeGreaterThan(items[i - 1].value)
  })
  it('Classement population : note sur l’origine des chiffres', async () => {
    const c = await generateContent({ kind: 'classement', set: 'pays-population' }, deps())
    expect(valid('classement', c)).toBe(true)
    expect(c).toMatchObject({ unit: 'habitants', note: expect.stringMatching(/Wikidata/) })
  })
  it('Classement et comparaison des prix du Juste Prix', async () => {
    const r = await generateContent({ kind: 'classement', set: 'prix', count: 5 }, deps())
    expect(valid('classement', r)).toBe(true)
    expect(r).toMatchObject({ unit: '€', prompt: 'Du moins cher au plus cher' })
    const c = await generateContent({ kind: 'comparaison', set: 'prix', count: 3 }, deps())
    expect(valid('comparaison', c)).toBe(true)
    expect(c).toMatchObject({ prompt: 'Lequel coûte le plus cher ?' })
  })
  it('Changer un élément de classement de records : l’anecdote suit', async () => {
    const current = [{ name: 'Bolide 0', value: 10 }, { name: 'Bolide 10', value: 93 }, { name: 'Bolide 20', value: 867 }]
    const r = await generateOne({ kind: 'classement', set: 'vitesses', current, index: 1 }, deps())
    expect(r).toMatchObject({ anecdote: expect.stringMatching(/^Record /) })
  })
  it('Comparaison hauteurs : monuments contre personnages fictifs', async () => {
    const c = await generateContent({ kind: 'comparaison', set: 'hauteurs' }, deps())
    expect(valid('comparaison', c)).toBe(true)
    if (!('pairs' in c)) throw new Error('format')
    expect(c.unit).toBe('m')
    const mixed = c.pairs.filter((p) => p.a.name.startsWith('Monument') !== p.b.name.startsWith('Monument'))
    expect(mixed.length).toBe(c.pairs.length)
  })
  it('images toutes en échec : erreur « indisponibles » (message pour l’animateur)', async () => {
    const copy = vi.fn(async () => { throw new Error('503') })
    await expect(generateContent({ kind: 'visages', categories: 'all' }, deps({ copy }))).rejects.toThrow(ImagesUnavailableError)
  })
  it('Juste Prix : 4 objets valides de thèmes différents, hors banque, avec la note des prix indicatifs', async () => {
    const questions: QuestionRow[] = [{ id: 'q', themeId: 't', format: 'juste-prix', content: { items: [{ name: 'Objet 0' }] }, points: 1 }]
    const c = await generateContent({ kind: 'juste-prix' }, deps({ questions }))
    expect(valid('juste-prix', c)).toBe(true)
    if (!('items' in c) || !('seconds' in c) || 'prompt' in c) throw new Error('format')
    const items = c.items as { name: string; image: string; price: number }[]
    expect(items).toHaveLength(4)
    expect(items.some((i) => i.name === 'Objet 0')).toBe(false)
    expect(new Set(items.map((i) => ref.prices.find((p) => p.name === i.name)!.theme)).size).toBe(4)
    expect(items.every((i) => i.image.startsWith('copie/'))).toBe(true)
    expect(c).toMatchObject({ note: expect.stringMatching(/indicatifs/) })
  })
  it('base épuisée : NotEnoughError remonte', async () => {
    const questions: QuestionRow[] = [{ id: 'q', themeId: 't', format: 'duel', content: { variant: 'orthographe', words: ref.words.map((w) => w.word) }, points: 1 }]
    await expect(generateContent({ kind: 'orthographe' }, deps({ questions }))).rejects.toThrow(NotEnoughError)
  })
})

describe('generateOne', () => {
  it('Changer un visage : inédit, image copiée', async () => {
    const r = await generateOne({ kind: 'visages', categories: ['sport'], current: ['Star 1', 'Star 4'] }, deps())
    expect(r).toMatchObject({ image: expect.stringMatching(/^copie\//) })
    expect(['Star 1', 'Star 4']).not.toContain((r as { name: string }).name)
  })
  it('Changer un mot : même niveau que le mot remplacé', async () => {
    const r = await generateOne({ kind: 'orthographe', current: ['mot3', 'mot9'], index: 1 }, deps())
    const w = ref.words.find((x) => x.word === (r as { word: string }).word)!
    expect(w.level).toBe(5)
  })
})

describe('generateOne Juste Prix', () => {
  it('Changer un objet : inédit, d’un thème absent du ticket, prix fourni', async () => {
    const current = ['Objet 0', 'Objet 1', 'Objet 2'] // thèmes experience, service, maison
    const r = await generateOne({ kind: 'juste-prix', current }, deps())
    if (!('price' in r)) throw new Error('forme')
    expect(current).not.toContain(r.name)
    expect(['experience', 'service', 'maison']).not.toContain(ref.prices.find((p) => p.name === r.name)!.theme)
    expect(r.image).toMatch(/^copie\//)
  })
})

describe('createDrapeauxPage', () => {
  it('réutilise un thème « drapeaux » existant malgré la casse', async () => {
    const created: string[] = []
    const db = {
      listThemes: async () => [{ id: 'tx', name: 'drapeaux ' }],
      createTheme: async (name: string) => { created.push(name); return { id: 'new' } },
      saveQuestion: async (input: { themeId: string }) => { expect(input.themeId).toBe('tx'); return { id: 'q' } },
    }
    await createDrapeauxPage({ ...deps(), db })
    expect(created).toEqual([])
  })
  it('drapeaux non copiables : erreur « indisponibles », rien n’est enregistré', async () => {
    const saveQuestion = vi.fn(async () => ({ id: 'q' }))
    const db = { listThemes: async () => [], createTheme: async () => ({ id: 't' }), saveQuestion }
    await expect(createDrapeauxPage({ ...deps({ copy: async () => { throw new Error('x') } }), db })).rejects.toThrow(ImagesUnavailableError)
    expect(saveQuestion).not.toHaveBeenCalled()
  })
  it('crée le thème une seule fois et 6 questions de pays inédits', async () => {
    const themes: { id: string; name: string }[] = []
    const saved: { themeId: string; format: string; content: { countryCode: string; flagImage: string } }[] = []
    const db = {
      listThemes: async () => themes,
      createTheme: async (name: string) => { const t = { id: `t${themes.length}`, name }; themes.push(t); return { id: t.id } },
      saveQuestion: async (input: { themeId: string; format: 'drapeaux'; content: unknown; points: number }) => {
        saved.push(input as never)
        return { id: `q${saved.length}` }
      },
    }
    const questions: QuestionRow[] = [{ id: 'x', themeId: 't', format: 'drapeaux', content: { countryCode: 'fr' }, points: 1 }]
    const first = await createDrapeauxPage({ ...deps({ questions }), db })
    await createDrapeauxPage({ ...deps({ questions }), db })
    expect(themes).toEqual([{ id: 't0', name: 'Drapeaux' }])
    expect(first.questionIds).toHaveLength(6)
    expect(saved).toHaveLength(12)
    expect(saved.some((s) => s.content.countryCode === 'fr')).toBe(false)
    expect(saved.every((s) => s.format === 'drapeaux' && s.content.flagImage.startsWith('copie/'))).toBe(true)
  })
})
