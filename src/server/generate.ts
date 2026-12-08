import type { PeopleCategory, RecordSet, RefDatasets, RefPerson } from '@/data/reference/types'
import type { DuelContent } from '@/formats/duel/definition'
import type { ClassementContent, ClassementItem } from '@/formats/classement/definition'
import type { ComparaisonContent, ComparaisonItem } from '@/formats/comparaison/definition'
import type { DrapeauxContent } from '@/formats/drapeaux/definition'
import type { JustePrixContent } from '@/formats/juste-prix/definition'
import { validateQuestionContent } from '@/formats/registry'
import { flagSourceUrl } from '@/lib/countries'
import { normalizeAnswer } from '@/lib/matching'
import { pickCountries } from '@/lib/generate/drapeaux'
import { bankExclusions } from '@/lib/generate/exclusions'
import { pickFaces } from '@/lib/generate/faces'
import { pickPairs } from '@/lib/generate/pairs'
import { pickPriceReplacement, pickPrices } from '@/lib/generate/prices'
import { ImagesUnavailableError, NotEnoughError, type Rand } from '@/lib/generate/random'
import { pickRanking, replaceInRanking, type Measured } from '@/lib/generate/ranking'
import { RANKING_COUNT, type PairSet, type RankingSet } from '@/lib/generate/sets'
import { pickWordAt, pickWords } from '@/lib/generate/words'
import type { QuestionRow, ThemeRow } from './atelier'

export type { PairSet, RankingSet }

export type GenerateRequest =
  | { kind: 'visages'; categories: PeopleCategory[] | 'all'; count?: number }
  | { kind: 'orthographe'; count?: number }
  | { kind: 'classement'; set: RankingSet; count?: number }
  | { kind: 'comparaison'; set: PairSet; count?: number }
  | { kind: 'juste-prix'; count?: number }

/** « Changer » un seul élément ; `current` = ce qui est déjà dans le formulaire (jamais re-tiré). */
export type ReplaceRequest =
  | { kind: 'juste-prix'; current: string[] }
  | { kind: 'visages'; categories: PeopleCategory[] | 'all'; current: string[]; replace?: string }
  | { kind: 'orthographe'; current: string[]; index: number }
  | { kind: 'classement'; set: RankingSet; current: { name: string; value: number }[]; index: number }
  | { kind: 'comparaison'; set: PairSet; current: string[] }

export type ReplaceResult =
  | { name: string; image: string; price: number }
  | { name: string; image: string }
  | { word: string; def: string }
  | ClassementItem
  | { a: ComparaisonItem; b: ComparaisonItem }

export interface GenDeps {
  questions: QuestionRow[]
  ref: RefDatasets
  /** Copie une image distante dans le stockage, renvoie le chemin. */
  copy: (url: string) => Promise<string>
  rand: Rand
}

/** Essais de tirage par place quand une image ne se copie pas. */
const MAX_TRIES = 3
const CONCURRENCY = 5

type SetConfig = { prompt: string; unit: string; note?: string; pool: (r: RefDatasets) => Measured[] }
/**
 * Éléments d'un jeu de records. Notoriété (nombre de langues Wikipédia) élevée à `steep` : les pays ont tous
 * 220 à 430 langues, il faut une pente forte pour que la France sorte plus souvent que les Îles Marshall.
 */
const records = (set: RecordSet, steep = 1) => (r: RefDatasets): Measured[] => r.records.filter((x) => x.set === set).map((x) => ({
  id: x.id, name: x.name, value: x.value, source: x.source, image: x.image, kind: set, ...(x.anecdote ? { anecdote: x.anecdote } : {}),
  ...(x.fame ? { weight: (x.fame / 100) ** steep } : {}),
}))
const prices = (r: RefDatasets): Measured[] => r.prices.map((p) => ({ id: p.id, name: p.name, value: p.price, source: p.source, image: p.image, kind: 'prix' }))
const POP_NOTE = 'Populations arrondies, d’après Wikidata (chiffres des dernières années connues).'
const PRICE_RANK_NOTE = 'Prix indicatifs (moyennes constatées en France, 2025, ou dernière vente connue) : à ajuster si besoin.'

const RANKINGS: Record<RankingSet, SetConfig> = {
  vitesses: { prompt: 'Du plus lent au plus rapide', unit: 'km/h', pool: records('vitesses') },
  hauteurs: { prompt: 'Du plus bas au plus haut', unit: 'm', pool: records('hauteurs') },
  profondeurs: { prompt: 'Du moins profond au plus profond', unit: 'm', pool: records('profondeurs') },
  longevite: { prompt: 'De la vie la plus courte à la plus longue (records connus)', unit: 'ans', pool: records('longevite') },
  'pays-population': { prompt: 'Du moins peuplé au plus peuplé', unit: 'habitants', note: POP_NOTE, pool: records('pays-population', 4) },
  'pays-superficie': { prompt: 'Du plus petit au plus grand', unit: 'km²', pool: records('pays-superficie', 4) },
  montagnes: { prompt: 'De la plus basse à la plus haute', unit: 'm', pool: records('montagnes', 2) },
  prix: { prompt: 'Du moins cher au plus cher', unit: '€', note: PRICE_RANK_NOTE, pool: prices },
  'animaux-poids': { prompt: 'Du plus léger au plus lourd', unit: 'kg', pool: (r) => r.animals.map((a) => ({ ...a, value: a.weightKg, kind: 'animal' })) },
  'monuments-hauteur': { prompt: 'Du plus petit au plus grand', unit: 'm', pool: (r) => r.monuments.map((m) => ({ id: m.id, name: m.name, source: m.source, image: m.image, value: m.heightM, kind: 'monument', weight: m.fame })) },
  'fictifs-taille': { prompt: 'Du plus petit au plus grand', unit: 'm', pool: (r) => r.fictional.map((f) => ({ ...f, value: f.heightM, kind: 'fictif' })) },
}
const PAIRS: Record<PairSet, SetConfig> = {
  hauteurs: {
    prompt: 'Lequel est le plus grand ?', unit: 'm',
    pool: (r) => [...RANKINGS['monuments-hauteur'].pool(r), ...RANKINGS['fictifs-taille'].pool(r)],
  },
  poids: { prompt: 'Lequel est le plus lourd ?', unit: 'kg', pool: (r) => RANKINGS['animaux-poids'].pool(r) },
  vitesses: { prompt: 'Lequel est le plus rapide ?', unit: 'km/h', pool: records('vitesses') },
  population: { prompt: 'Lequel est le plus peuplé ?', unit: 'habitants', note: POP_NOTE, pool: records('pays-population', 4) },
  prix: { prompt: 'Lequel coûte le plus cher ?', unit: '€', note: PRICE_RANK_NOTE, pool: prices },
}

const strip = (m: Measured): ComparaisonItem => ({ name: m.name, value: m.value, source: m.source, image: m.image })
/** Élément de classement : comme `strip`, avec l'anecdote du record (détenteur, date). */
const rankItem = (m: Measured) => ({ ...strip(m), ...(m.anecdote ? { anecdote: m.anecdote } : {}) })

function itemId(rand: Rand, taken: Set<string>): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  for (;;) {
    const id = Array.from({ length: 6 }, () => chars[Math.floor(rand() * chars.length)]).join('')
    if (!taken.has(id)) { taken.add(id); return id }
  }
}

/** Copie les images de `items` (5 à la fois) ; une place dont l'image échoue est re-tirée par `redraw`. */
async function withImages<T>(
  items: T[], imageOf: (t: T) => string, nameOf: (t: T) => string, copy: GenDeps['copy'],
  redraw: (exclude: Set<string>, index: number, current: T[]) => T,
): Promise<{ item: T; path: string }[]> {
  const current = [...items]
  const out: ({ item: T; path: string } | null)[] = items.map(() => null)
  const failed = new Set<string>()
  let next = 0
  let aborted = false
  async function slot(i: number) {
    for (let tries = 0; tries < MAX_TRIES && !aborted; tries++) {
      try {
        out[i] = { item: current[i], path: await copy(imageOf(current[i])) }
        return
      } catch {
        failed.add(normalizeAnswer(nameOf(current[i])))
        const exclude = new Set([...failed, ...current.map((c) => normalizeAnswer(nameOf(c)))])
        current[i] = redraw(exclude, i, current)
      }
    }
    aborted = true
    throw new ImagesUnavailableError('Images indisponibles pour le moment, réessaie dans un instant.')
  }
  // Une place en échec arrête les autres (inutile de copier des images pour une réponse déjà en erreur).
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length && !aborted) await slot(next++)
  }))
  return out as { item: T; path: string }[]
}

function checked<C>(format: 'duel' | 'classement' | 'comparaison' | 'juste-prix', content: C): C {
  const v = validateQuestionContent(format, content)
  if (!v.ok) throw new Error(`Contenu généré invalide : ${v.errors.join(' ; ')}`)
  return content
}

/** Note de la question Juste Prix générée : les prix de la base sont des moyennes, pas des tarifs relevés. */
export const PRICE_NOTE = 'Prix indicatifs (moyennes constatées en France, 2025) : à ajuster si besoin.'

export async function generateContent(req: GenerateRequest, deps: GenDeps): Promise<DuelContent | ClassementContent | ComparaisonContent | JustePrixContent> {
  const ex = bankExclusions(deps.questions)
  const { ref, rand, copy } = deps
  if (req.kind === 'juste-prix') {
    const items = pickPrices(ref.prices, { count: req.count ?? 4, exclude: ex.prices }, rand)
    const done = await withImages(items, (p) => p.image, (p) => p.name, copy,
      (exclude, i, current) => pickPriceReplacement(ref.prices, {
        exclude: new Set([...ex.prices, ...exclude]), themes: new Set(current.filter((_, j) => j !== i).map((p) => p.theme)),
      }, rand))
    const ids = new Set<string>()
    return checked('juste-prix', {
      seconds: 60, note: PRICE_NOTE,
      items: done.map(({ item, path }) => ({ id: itemId(rand, ids), name: item.name, image: path, price: item.price })),
    })
  }
  if (req.kind === 'visages') {
    const opts = { categories: req.categories, exclude: ex.faces }
    const faces = pickFaces(ref.people, { ...opts, count: req.count ?? 20 }, rand)
    const done = await withImages(faces, (p) => p.image, (p) => p.name, copy,
      (exclude, i, current) => pickFaces(ref.people, {
        ...opts, count: 1, exclude: new Set([...ex.faces, ...exclude]), grid: current.filter((_, j) => j !== i).map((p) => p.category),
      }, rand)[0])
    return checked('duel', { variant: 'visages', lives: 1, seconds: 30, faces: done.map(({ item, path }) => ({ name: item.name, image: path })) })
  }
  if (req.kind === 'orthographe') {
    const words = pickWords(ref.words, { count: req.count ?? 20, exclude: ex.words }, rand)
    return checked('duel', { variant: 'orthographe', lives: 3, words: words.map((w) => w.word), defs: words.map((w) => w.def) })
  }
  if (req.kind === 'classement') {
    const cfg = RANKINGS[req.set]
    const pool = cfg.pool(ref)
    const items = pickRanking(pool, { count: req.count ?? RANKING_COUNT, exclude: ex.measured }, rand)
    const done = await withImages(items, (m) => m.image, (m) => m.name, copy,
      (exclude, i, current) => replaceInRanking(pool.filter((m) => !exclude.has(normalizeAnswer(m.name)) && !ex.measured.has(normalizeAnswer(m.name))), current, i, rand))
    const ids = new Set<string>()
    return checked('classement', {
      prompt: cfg.prompt, direction: 'asc', unit: cfg.unit, seconds: 60, ...(cfg.note ? { note: cfg.note } : {}),
      items: done.map(({ item, path }) => ({ id: itemId(rand, ids), ...rankItem(item), image: path })).sort((a, b) => a.value - b.value),
    })
  }
  const cfg = PAIRS[req.set]
  const pool = cfg.pool(ref)
  const pairs = pickPairs(pool, { count: req.count ?? 5, exclude: ex.measured }, rand)
  const flat = pairs.flat()
  const paths = await withImages(flat, (m) => m.image, (m) => m.name, copy, () => {
    throw new NotEnoughError('Une image ne se copie pas : relance la génération.')
  })
  return checked('comparaison', {
    prompt: cfg.prompt, direction: 'max', unit: cfg.unit, seconds: 20, ...(cfg.note ? { note: cfg.note } : {}),
    pairs: pairs.map((_, i) => ({ a: { ...strip(flat[2 * i]), image: paths[2 * i].path }, b: { ...strip(flat[2 * i + 1]), image: paths[2 * i + 1].path } })),
  })
}

export async function generateOne(req: ReplaceRequest, deps: GenDeps): Promise<ReplaceResult> {
  const ex = bankExclusions(deps.questions)
  const { ref, rand, copy } = deps
  const norm = (xs: string[]) => new Set(xs.map(normalizeAnswer))
  if (req.kind === 'juste-prix') {
    const byName = new Map(ref.prices.map((p) => [normalizeAnswer(p.name), p.theme]))
    const themes = new Set(req.current.flatMap((n) => byName.get(normalizeAnswer(n)) ?? []))
    const draw = (extra: Set<string>) => pickPriceReplacement(ref.prices, { exclude: new Set([...ex.prices, ...norm(req.current), ...extra]), themes }, rand)
    const [{ item, path }] = await withImages([draw(new Set())], (p) => p.image, (p) => p.name, copy, draw)
    return { name: item.name, image: path, price: item.price }
  }
  if (req.kind === 'visages') {
    const exclude = new Set([...ex.faces, ...norm(req.current)])
    // Composition de la grille sans le visage remplacé (noms tapés à la main : catégorie inconnue, ignorés).
    const byName = new Map(ref.people.map((p) => [normalizeAnswer(p.name), p.category]))
    const rest = [...req.current]
    const at = req.replace === undefined ? -1 : rest.findIndex((n) => normalizeAnswer(n) === normalizeAnswer(req.replace!))
    if (at >= 0) rest.splice(at, 1)
    const grid = rest.flatMap((n) => byName.get(normalizeAnswer(n)) ?? [])
    const draw = (extra: Set<string>): RefPerson =>
      pickFaces(ref.people, { categories: req.categories, count: 1, exclude: new Set([...exclude, ...extra]), grid }, rand)[0]
    const [{ item, path }] = await withImages([draw(new Set())], (p) => p.image, (p) => p.name, copy, draw)
    return { name: item.name, image: path }
  }
  if (req.kind === 'orthographe') {
    const target = normalizeAnswer(req.current[req.index] ?? '')
    const level = ref.words.find((w) => normalizeAnswer(w.word) === target)?.level ?? 3
    const w = pickWordAt(ref.words, level, new Set([...ex.words, ...norm(req.current)]), rand)
    return { word: w.word, def: w.def }
  }
  if (req.kind === 'classement') {
    const cfg = RANKINGS[req.set]
    const pool = cfg.pool(ref).filter((m) => !ex.measured.has(normalizeAnswer(m.name)))
    const current: Measured[] = req.current.map((c, i) => ({ id: `cur${i}`, name: c.name, value: c.value, source: '', image: '' }))
    const draw = (extra: Set<string>) => replaceInRanking(pool.filter((m) => !extra.has(normalizeAnswer(m.name))), current, req.index, rand)
    const [{ item, path }] = await withImages([draw(new Set())], (m) => m.image, (m) => m.name, copy, (extra) => draw(extra))
    return { id: itemId(rand, new Set()), ...rankItem(item), image: path }
  }
  const cfg = PAIRS[req.set]
  const [[a, b]] = pickPairs(cfg.pool(ref), { count: 1, exclude: new Set([...ex.measured, ...norm(req.current)]) }, rand)
  const [pa, pb] = await withImages([a, b], (m) => m.image, (m) => m.name, copy, () => {
    throw new NotEnoughError('Une image ne se copie pas : réessaie.')
  })
  return { a: { ...strip(a), image: pa.path }, b: { ...strip(b), image: pb.path } }
}

export interface DrapeauxDb {
  listThemes: () => Promise<ThemeRow[]>
  createTheme: (name: string) => Promise<{ id: string }>
  saveQuestion: (input: { themeId: string; format: 'drapeaux'; content: unknown; points: number }) => Promise<{ id: string }>
}

export const DRAPEAUX_THEME = 'Drapeaux'

/** Page de 6 drapeaux : 6 questions créées dans le thème « Drapeaux » (créé au besoin), pays absents de la banque. */
export async function createDrapeauxPage(deps: GenDeps & { db: DrapeauxDb }): Promise<{ questionIds: string[]; countries: string[] }> {
  const ex = bankExclusions(deps.questions)
  const countries = pickCountries(ex.countries, deps.rand)
  const flags = await Promise.all(countries.map((c) => deps.copy(flagSourceUrl(c.code)))).catch(() => {
    throw new ImagesUnavailableError('Drapeaux indisponibles pour le moment, réessaie dans un instant.')
  })
  const wanted = normalizeAnswer(DRAPEAUX_THEME)
  const theme = (await deps.db.listThemes()).find((t) => normalizeAnswer(t.name) === wanted) ?? (await deps.db.createTheme(DRAPEAUX_THEME))
  const questionIds: string[] = []
  for (const [i, c] of countries.entries()) {
    const content: DrapeauxContent = { countryCode: c.code, country: c.name, aliases: c.aliases, flagImage: flags[i] }
    questionIds.push((await deps.db.saveQuestion({ themeId: theme.id, format: 'drapeaux', content, points: 1 })).id)
  }
  return { questionIds, countries: countries.map((c) => c.name) }
}
