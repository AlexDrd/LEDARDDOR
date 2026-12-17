import { describe, expect, it, vi } from 'vitest'
import type { RefDatasets } from '@/data/reference/types'
import { getFormat } from '@/formats/registry'
import { seeded, ImagesUnavailableError, NotEnoughError } from '@/lib/generate/random'
import { copyImageToMedia } from '@/server/copy-image'
import { fillReserve, generateContent, generateOne, measuredPool, searchReference, type GenDeps } from '@/server/generate'
import { drawAny, drawQuestions, pickFromBank } from '@/server/draw'
import { flagLevelOf } from '@/lib/flag-levels'
import type { QuestionRow } from '@/server/atelier'
import type { FormatId } from '@/formats/types'

const IMG = 'https://upload.wikimedia.org/x'
const SRC = 'https://fr.wikipedia.org/wiki/X'
const ref: RefDatasets = {
  people: Array.from({ length: 60 }, (_, i) => ({ id: `Q${i}`, name: `Star ${i}`, category: (['cinema', 'sport', 'musique'] as const)[i % 3], fame: 50, image: `${IMG}/p${i}.jpg` })),
  animals: Array.from({ length: 40 }, (_, i) => ({ id: `Q${100 + i}`, name: `Animal ${i}`, weightKg: Math.round(1.3 ** i * 100) / 100, source: SRC, image: `${IMG}/a${i}.jpg` })),
  monuments: Array.from({ length: 30 }, (_, i) => ({ id: `Q${200 + i}`, name: `Monument ${i}`, heightM: 10 + i * 3, country: 'France', fame: 20, source: SRC, image: `${IMG}/m${i}.jpg` })),
  fictional: Array.from({ length: 30 }, (_, i) => ({ id: `seed:f${i}`, name: `Héros ${i}`, heightM: 11 + i * 3, work: 'Œuvre', source: SRC, image: `${IMG}/f${i}.jpg` })),
  words: Array.from({ length: 50 }, (_, i) => ({ word: `mot${i}`, level: ((i % 5) + 1) as 1, def: `déf ${i}` })),
  prices: Array.from({ length: 30 }, (_, i) => ({ id: `seed:o${i}`, name: `Objet ${i}`, price: 10 * (i + 1), theme: (['experience', 'service', 'maison', 'mode', 'loisir', 'tech', 'vehicule', 'animal', 'gastronomie', 'insolite'] as const)[i % 10], source: SRC, image: `${IMG}/o${i}.jpg` })),
  pongistes: Array.from({ length: 12 }, (_, i) => ({ id: `Q${900 + i}`, name: `Pongiste ${i}`, sex: 'F' as const, countryCode: (['de', 'fr', 'lu', 'gb-eng'] as const)[i % 4], bornIn: 'Chine', rank: i < 4 ? i + 1 : undefined, fame: 10, source: SRC, image: `${IMG}/t${i}.jpg` })),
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
  it('Calcul mental : 20 calculs valides, catégories choisies respectées', async () => {
    const c = await generateContent({ kind: 'calcul', levels: ['additions', 'mixtes'], count: 20 }, deps())
    expect(valid('duel', c)).toBe(true)
    if (!('variant' in c) || c.variant !== 'calcul') throw new Error('variante')
    expect(c.calcs).toHaveLength(20)
    expect(c.calcs.slice(0, 10).every((x) => x.q.includes('+') && !x.q.includes('×'))).toBe(true)
    expect(c.calcs.slice(10).every((x) => x.q.includes('×'))).toBe(true)
  })
  it('Calcul mental par défaut : un BO7 (7 calculs, la première équipe à 4 bonnes réponses gagne)', async () => {
    const c = await generateContent({ kind: 'calcul' }, deps())
    if (!('variant' in c) || c.variant !== 'calcul') throw new Error('variante')
    expect(c.calcs).toHaveLength(7)
    expect(c.lives).toBe(4)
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

describe('generateOne Drapeaux', () => {
  it('Changer de pays : ni le pays affiché, ni un pays déjà dans la banque', async () => {
    const questions: QuestionRow[] = [{ id: 'q', themeId: 't', format: 'drapeaux', content: { countryCode: 'de' }, points: 1 }]
    for (let s = 0; s < 30; s++) {
      const r = await generateOne({ kind: 'drapeau', current: ['fr'] }, deps({ questions, rand: seeded(s) }))
      if (!('countryCode' in r)) throw new Error('forme')
      expect(['fr', 'de']).not.toContain(r.countryCode)
      expect(r.country.length).toBeGreaterThan(0)
    }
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
  it('objet choisi dans la recherche : celui-là, prix de la base, image copiée', async () => {
    const r = await generateOne({ kind: 'juste-prix', current: ['Objet 0'], pick: 'objet 7' }, deps())
    expect(r).toEqual({ name: 'Objet 7', price: 80, image: 'copie/o7.jpg' })
  })
  it('objet choisi absent de la base : erreur lisible', async () => {
    await expect(generateOne({ kind: 'juste-prix', current: [], pick: 'Licorne' }, deps())).rejects.toThrow('introuvable')
  })
})

/** Banque en mémoire : thèmes et questions créés par les générateurs. */
function memoryDb(themes: { id: string; name: string }[] = []) {
  const saved: { themeId: string; format: FormatId; content: unknown; points: number }[] = []
  return {
    saved, themes,
    db: {
      listThemes: async () => themes,
      createTheme: async (name: string) => { const t = { id: `t${themes.length}`, name }; themes.push(t); return { id: t.id } },
      saveQuestion: async (input: { themeId: string; format: FormatId; content: unknown; points: number }) => { saved.push(input); return { id: `q${saved.length}` } },
    },
  }
}

describe('fillReserve', () => {
  it('drapeaux : N questions inédites (ni dans la banque, ni deux fois dans la fournée), enregistrées dans le thème', async () => {
    const { db, saved } = memoryDb()
    const questions: QuestionRow[] = [{ id: 'x', themeId: 'autre', format: 'drapeaux', content: { countryCode: 'fr' }, points: 1 }]
    const r = await fillReserve({ themeId: 'geo', count: 10, request: { kind: 'drapeaux' } }, { ...deps({ questions }), db })
    expect(r.created).toBe(10)
    const codes = saved.map((x) => (x.content as { countryCode: string }).countryCode)
    expect(new Set(codes).size).toBe(10)
    expect(codes).not.toContain('fr')
    expect(saved.every((x) => x.themeId === 'geo' && x.format === 'drapeaux' && getFormat('drapeaux').schema.safeParse(x.content).success)).toBe(true)
  })
  it('drapeaux : 2 points pour les très difficiles (îles), 1 pour les autres', async () => {
    const hard = memoryDb()
    await fillReserve({ themeId: 'geo', count: 3, request: { kind: 'drapeaux', level: 5 } }, { ...deps(), db: hard.db })
    expect(hard.saved.map((x) => x.points)).toEqual([2, 2, 2])
    const easy = memoryDb()
    await fillReserve({ themeId: 'geo', count: 3, request: { kind: 'drapeaux', level: 1 } }, { ...deps(), db: easy.db })
    expect(easy.saved.map((x) => x.points)).toEqual([1, 1, 1])
  })
  it('Duel Visages : 3 points', async () => {
    const { db, saved } = memoryDb()
    await fillReserve({ themeId: 'v', count: 1, request: { kind: 'visages', categories: 'all' } }, { ...deps(), db })
    expect(saved.map((x) => x.points)).toEqual([3])
  })
  it('Juste Prix : jamais deux fois le même objet dans la fournée', async () => {
    const { db, saved } = memoryDb()
    await fillReserve({ themeId: 'jp', count: 5, request: { kind: 'juste-prix', count: 4 } }, { ...deps(), db })
    const names = saved.flatMap((x) => (x.content as { items: { name: string }[] }).items.map((i) => i.name))
    expect(names).toHaveLength(20)
    expect(new Set(names).size).toBe(20)
    expect(saved.every((x) => x.format === 'juste-prix')).toBe(true)
  })
  it('plus assez d’inédits en route : garde ce qui est créé et dit pourquoi', async () => {
    const { db } = memoryDb()
    const r = await fillReserve({ themeId: 'jp', count: 20, request: { kind: 'juste-prix', count: 6 } }, { ...deps(), db })
    expect(r.created).toBe(5) // 30 objets dans la base, 6 par ticket
    expect(r.stopped).toBeTruthy()
  })
  it('rien de créé (images indisponibles) : erreur, rien d’enregistré', async () => {
    const { db, saved } = memoryDb()
    await expect(fillReserve({ themeId: 'g', count: 3, request: { kind: 'drapeaux' } }, { ...deps({ copy: async () => { throw new Error('x') } }), db }))
      .rejects.toThrow(ImagesUnavailableError)
    expect(saved).toEqual([])
  })
  it('duel : le format suit la variante', async () => {
    const { db, saved } = memoryDb()
    await fillReserve({ themeId: 'd', count: 2, request: { kind: 'calcul' } }, { ...deps(), db })
    expect(saved.map((x) => x.format)).toEqual(['duel', 'duel'])
  })
})

describe('pioche du quiz', () => {
  const row = (id: string, format: FormatId, themeId = 'geo', countryCode?: string): QuestionRow =>
    ({ id, themeId, format, content: countryCode ? { countryCode } : {}, points: 1 })
  const bank = [
    row('d1', 'drapeaux', 'geo', 'fr'), row('d2', 'drapeaux', 'geo', 'de'), row('d3', 'drapeaux', 'autre', 'jp'), row('d4', 'drapeaux', 'geo', 'it'),
    row('j1', 'juste-prix'),
  ]
  const levels = (qs: QuestionRow[]) => qs.map((q) => flagLevelOf(q.content))
  const usage = { d2: [{ id: 'quizB', title: 'Autre quiz' }], d4: [{ id: 'quizA', title: 'Ce quiz' }] }
  it('jamais utilisées dans un autre quiz, ni déjà dans celui-ci ; le thème filtre', () => {
    const base = { format: 'drapeaux' as const, count: 6, quizId: 'quizA', exclude: ['d1'] }
    expect(pickFromBank(bank, usage, base, seeded(1)).map((q) => q.id).sort()).toEqual(['d3', 'd4'])
    expect(pickFromBank(bank, usage, { ...base, themeId: 'geo' }, seeded(1)).map((q) => q.id)).toEqual(['d4'])
  })
  it('drapeaux qui manquent : créés à la volée dans le thème « Drapeaux » (réutilisé malgré la casse)', async () => {
    const { db, saved, themes } = memoryDb([{ id: 'tx', name: 'drapeaux ' }])
    const r = await drawQuestions({ format: 'drapeaux', count: 6, quizId: 'quizA', exclude: [] }, { ...deps({ questions: bank }), db, usage })
    expect(r.questions).toHaveLength(6)
    expect(r.missing).toBe(0)
    expect(saved).toHaveLength(3) // d1, d3, d4 piochés ; 3 créés
    expect(saved.every((x) => x.themeId === 'tx')).toBe(true)
    expect(themes).toHaveLength(1)
  })
  it('drapeaux : un tableau progressif, du plus facile au plus dur (Europe ×2, Amériques, Asie, Afrique, Îles)', async () => {
    const { db } = memoryDb()
    const r = await drawQuestions({ format: 'drapeaux', count: 6, quizId: 'quizA', exclude: [] }, { ...deps({ questions: bank }), db, usage })
    expect(levels(r.questions)).toEqual([1, 1, 2, 3, 4, 5])
    expect(r.questions.map((q) => q.id)).toEqual(expect.arrayContaining(['d1', 'd3', 'd4']))
    const codes = r.questions.map((q) => (q.content as { countryCode: string }).countryCode)
    expect(new Set(codes).size).toBe(6)
  })
  it('drapeaux : ↻ remplace par un drapeau du même niveau', async () => {
    const { db } = memoryDb()
    for (const [like, level] of [['d3', 3], ['d1', 1]] as const) {
      const r = await drawQuestions({ format: 'drapeaux', count: 1, quizId: 'quizA', exclude: ['d1', 'd3'], like }, { ...deps({ questions: bank }), db, usage })
      expect(levels(r.questions)).toEqual([level])
    }
  })
  it('drapeaux : un niveau épuisé est remplacé par un autre drapeau inédit', async () => {
    const { db } = memoryDb()
    const europe = 'al de ad at by be ba bg cy hr dk es ee fi fr gr hu ie is it lv li lt lu mk mt md mc me no nl pl pt cz ro gb ru sm rs sk si se ch ua va xk'.split(' ')
    const questions = europe.map((c, i) => row(`e${i}`, 'drapeaux', 'geo', c))
    const used = Object.fromEntries(questions.map((q) => [q.id, [{ id: 'autre', title: 'Autre' }]]))
    const r = await drawQuestions({ format: 'drapeaux', count: 6, quizId: 'quizA', exclude: [] }, { ...deps({ questions }), db, usage: used })
    expect(r.questions).toHaveLength(6)
    expect(r.missing).toBe(0)
    expect(levels(r.questions)).not.toContain(1)
    expect(levels(r.questions)).toEqual([...levels(r.questions)].sort())
  })
  it('« + 1 au hasard » : un jeu qui a encore des inédites ; 6 drapeaux s’il tombe dessus', async () => {
    const { db } = memoryDb()
    const seen = new Set<string>()
    for (let seed = 1; seed <= 20; seed++) {
      const r = await drawAny({ quizId: 'quizA', exclude: [] }, { ...deps({ questions: bank, rand: seeded(seed) }), db, usage })
      seen.add(String(r.format))
      expect(r.questions).toHaveLength(r.format === 'drapeaux' ? 6 : 1)
      expect(r.questions.every((q) => q.format === r.format)).toBe(true)
    }
    expect(seen).toEqual(new Set(['drapeaux', 'juste-prix']))
  })
  it('« + 1 au hasard » : limité au thème choisi ; rien d’inédit, rien de pioché', async () => {
    const { db, saved } = memoryDb()
    const r = await drawAny({ quizId: 'quizA', exclude: [], themeId: 'autre' }, { ...deps({ questions: bank }), db, usage })
    expect(r.format).toBe('drapeaux')
    const none = await drawAny({ quizId: 'quizA', exclude: ['d1', 'd3', 'd4', 'j1'] }, { ...deps({ questions: bank }), db, usage })
    expect(none).toEqual({ questions: [], missing: 0, format: null })
    expect(saved.every((x) => x.themeId === 'autre')).toBe(true)
  })
  it('têtes : thème « Le jeu du raciste » créé au besoin ; autres jeux : on signale ce qui manque', async () => {
    const { db, themes } = memoryDb()
    const heads = await drawQuestions({ format: 'raciste', count: 3, quizId: 'q', exclude: [] }, { ...deps(), db, usage: {} })
    expect(heads.questions).toHaveLength(3)
    expect(themes.map((t) => t.name)).toEqual(['Le jeu du raciste'])
    const jp = await drawQuestions({ format: 'juste-prix', count: 1, quizId: 'q', exclude: ['j1'] }, { ...deps({ questions: bank }), db, usage: {} })
    expect(jp).toEqual({ questions: [], missing: 1 })
  })
})

describe('Le jeu du raciste', () => {
  it('Changer : un autre pongiste, absent de la banque et du formulaire, photo copiée', async () => {
    const questions: QuestionRow[] = [{ id: 'x', themeId: 't', format: 'raciste', content: { name: 'Pongiste 0' }, points: 1 }]
    for (let s = 0; s < 10; s++) {
      const r = await generateOne({ kind: 'raciste', current: ['Pongiste 1'] }, deps({ questions, rand: seeded(s) }))
      if (!('photo' in r)) throw new Error('forme')
      expect(['Pongiste 0', 'Pongiste 1']).not.toContain(r.name)
      expect(r.photo).toMatch(/^copie\/t\d+\.jpg$/)
      expect(getFormat('raciste').schema.safeParse(r).success).toBe(true)
    }
  })
})

describe('recherche dans la base depuis les éditeurs', () => {
  it('mesure : par jeu d’origine, sinon par unité (tous les jeux de cette unité), sans doublon', () => {
    expect(measuredPool(ref, { pairSet: 'vitesses' }).every((m) => m.name.startsWith('Bolide'))).toBe(true)
    const kg = measuredPool(ref, { unit: ' KG ' })
    expect(kg.some((m) => m.name === 'Animal 3')).toBe(true)
    expect(new Set(kg.map((m) => m.name)).size).toBe(kg.length)
    const m = measuredPool(ref, { unit: 'm' }).map((x) => x.name)
    expect(m).toContain('Monument 2')
    expect(m).toContain('Héros 2')
    expect(measuredPool(ref, { unit: 'parsecs' })).toEqual([])
    expect(measuredPool(ref, {})).toEqual([])
  })
  it('résultats lisibles : valeur avec unité, catégorie, définition, pays, prix', () => {
    expect(searchReference(ref, 'mesure', 'animal 3', { unit: 'kg' })[0]).toEqual({ name: 'Animal 3', detail: '2,2 kg', image: `${IMG}/a3.jpg` })
    expect(searchReference(ref, 'visage', 'star 4')[0]).toMatchObject({ name: 'Star 4', detail: 'Sport' })
    expect(searchReference(ref, 'mot', 'mot7')[0]).toEqual({ name: 'mot7', detail: 'déf 7' })
    expect(searchReference(ref, 'pongiste', 'pongiste 1')[0]).toMatchObject({ name: 'Pongiste 1', detail: 'France' })
    expect(searchReference(ref, 'prix', 'objet 2')[0]).toMatchObject({ name: 'Objet 2', detail: '30 €' })
    expect(searchReference(ref, 'mesure', 'animal', { unit: 'kg' })).toHaveLength(8)
  })
})

describe('choisir un élément précis (pick)', () => {
  it('mesure : valeur, source, anecdote et photo copiée', async () => {
    expect(await generateOne({ kind: 'mesure', pick: 'bolide 4', rankingSet: 'vitesses' }, deps()))
      .toEqual({ name: 'Bolide 4', value: 24, source: SRC, image: 'copie/v4.jpg', anecdote: 'Record 4', unit: 'km/h' })
    expect(await generateOne({ kind: 'mesure', pick: 'Animal 3', unit: 'kg' }, deps())).toMatchObject({ name: 'Animal 3', value: 2.2, image: 'copie/a3.jpg' })
    await expect(generateOne({ kind: 'mesure', pick: 'Licorne', unit: 'kg' }, deps())).rejects.toThrow('introuvable')
  })
  it('visage, mot, pongiste', async () => {
    expect(await generateOne({ kind: 'visages', categories: 'all', current: [], pick: 'star 9' }, deps())).toEqual({ name: 'Star 9', image: 'copie/p9.jpg' })
    expect(await generateOne({ kind: 'orthographe', current: ['mot1'], index: 0, pick: 'MOT12' }, deps())).toEqual({ word: 'mot12', def: 'déf 12' })
    expect(await generateOne({ kind: 'raciste', current: [], pick: 'Pongiste 2' }, deps())).toMatchObject({ name: 'Pongiste 2', country: 'Luxembourg', photo: 'copie/t2.jpg' })
  })
  it('photo qui ne se copie pas : erreur claire', async () => {
    await expect(generateOne({ kind: 'visages', categories: 'all', current: [], pick: 'Star 9' }, deps({ copy: async () => { throw new Error('404') } })))
      .rejects.toThrow(ImagesUnavailableError)
  })
})

describe('« Changer » sur une question rouverte (sans jeu d’origine)', () => {
  it('classement : tire dans les jeux de la même unité', async () => {
    const current = [{ name: 'Bolide 1', value: 13 }, { name: 'Bolide 8', value: 60 }, { name: 'Bolide 15', value: 284 }, { name: 'Bolide 22', value: 1355 }]
    const r = await generateOne({ kind: 'classement', unit: 'km/h', current, index: 1 }, deps())
    expect('name' in r && r.name.startsWith('Bolide')).toBe(true)
    expect(current.map((c) => c.name)).not.toContain('name' in r ? r.name : '')
  })
  it('comparaison : une paire de la même unité ; unité inconnue : message', async () => {
    const r = await generateOne({ kind: 'comparaison', unit: 'kg', current: ['Animal 1'] }, deps())
    if (!('a' in r)) throw new Error('paire')
    expect([r.a.name, r.b.name].every((n) => n.startsWith('Animal'))).toBe(true)
    await expect(generateOne({ kind: 'comparaison', unit: 'parsecs', current: [] }, deps())).rejects.toThrow('Unité inconnue')
  })
})

describe('recherche hors unité (personnage fictif dans une question en kg)', () => {
  it('propose le reste de la base après la bonne unité, marqué « valeur à taper »', () => {
    const found = searchReference(ref, 'mesure', 'héros 2', { unit: 'kg' })
    expect(found[0]).toEqual({ name: 'Héros 2', detail: '17 m', image: `${IMG}/f2.jpg`, outside: true })
    expect(found.length).toBeLessThanOrEqual(5)
    expect(found.every((r) => r.outside)).toBe(true)
    expect(searchReference(ref, 'mesure', 'animal', { unit: 'kg' }).some((r) => r.outside)).toBe(false)
  })
  it('choisi : photo copiée, lien et valeur dans son unité d’origine', async () => {
    expect(await generateOne({ kind: 'mesure', pick: 'Héros 2', unit: 'kg', outside: true }, deps()))
      .toMatchObject({ name: 'Héros 2', value: 17, unit: 'm', source: SRC, image: 'copie/f2.jpg' })
    await expect(generateOne({ kind: 'mesure', pick: 'Héros 2', unit: 'kg' }, deps())).rejects.toThrow('introuvable')
  })
})

describe('tailles au sens large (vraie base)', () => {
  it('le Destroyer de Dark Vador sort dans une question en mètres, et dans les tirages « Tailles »', async () => {
    const { loadReference } = await import('@/data/reference')
    const real = loadReference()
    const [first] = searchReference(real, 'mesure', 'destroyer', { unit: 'm' })
    expect(first).toMatchObject({ name: 'Destroyer stellaire impérial (Star Wars)' })
    expect(first.detail).toMatch(/^1\s?600 m$/)
    expect(first.outside).toBeUndefined()
    const sizes = measuredPool(real, { pairSet: 'hauteurs' }).map((m) => m.name)
    expect(sizes).toEqual(expect.arrayContaining(['Tour Eiffel', 'Destroyer stellaire impérial (Star Wars)', 'Titanic']))
  })
})

describe('suggestions déjà utilisées dans la banque', () => {
  it('marque les éléments présents dans une autre question, pas les autres', async () => {
    const { bankExclusions } = await import('@/lib/generate/exclusions')
    const bank = bankExclusions([
      { id: 'q', themeId: 't', format: 'classement', content: { items: [{ name: 'Animal 3' }] }, points: 1 },
      { id: 'r', themeId: 't', format: 'duel', content: { variant: 'visages', faces: [{ name: 'Star 4' }] }, points: 1 },
    ])
    const kg = searchReference(ref, 'mesure', 'animal 3', { unit: 'kg' }, 8, bank)
    expect(kg.find((r) => r.name === 'Animal 3')?.used).toBe(true)
    expect(kg.find((r) => r.name === 'Animal 30')?.used).toBeUndefined()
    expect(searchReference(ref, 'visage', 'star 4', {}, 8, bank)[0].used).toBe(true)
    expect(searchReference(ref, 'visage', 'star 4')[0].used).toBeUndefined()
  })
})
