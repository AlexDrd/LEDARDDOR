import { PEOPLE_CATEGORY_LABELS, type PeopleCategory, type RecordSet, type RefDatasets, type RefPerson } from '@/data/reference/types'
import { teamCountry } from '@/lib/pongistes'
import type { DuelContent } from '@/formats/duel/definition'
import type { ClassementContent, ClassementItem } from '@/formats/classement/definition'
import type { ComparaisonContent, ComparaisonItem } from '@/formats/comparaison/definition'
import type { DrapeauxContent } from '@/formats/drapeaux/definition'
import type { JustePrixContent } from '@/formats/juste-prix/definition'
import { validateQuestionContent } from '@/formats/registry'
import type { FormatId } from '@/formats/types'
import { flagSourceUrl } from '@/lib/countries'
import { normalizeAnswer } from '@/lib/matching'
import { pickCountries } from '@/lib/generate/drapeaux'
import { flagPointsOf, type FlagLevel } from '@/lib/flag-levels'
import { YEAR_UNIT } from '@/formats/classement/definition'
import { bankExclusions, type BankExclusions } from '@/lib/generate/exclusions'
import { pickFaces } from '@/lib/generate/faces'
import { pickPairs } from '@/lib/generate/pairs'
import { pickPriceReplacement, pickPrices } from '@/lib/generate/prices'
import { searchByName } from '@/lib/generate/search'
import { ImagesUnavailableError, NotEnoughError, type Rand } from '@/lib/generate/random'
import { pickRanking, replaceInRanking, yearAge, type Measured, type Scale, type Spread } from '@/lib/generate/ranking'
import { RANKING_COUNT, type PairSet, type RankingSet } from '@/lib/generate/sets'
import { pickCalcs, type CalcLevel } from '@/lib/generate/calculs'
import { pickWordAt, pickWords } from '@/lib/generate/words'
import { pickPongistes, racisteContent } from '@/lib/generate/raciste'
import type { RacisteContent } from '@/formats/raciste/definition'
import type { QuestionRow, ThemeRow } from './atelier'

export type { PairSet, RankingSet }

export type GenerateRequest =
  | { kind: 'visages'; categories: PeopleCategory[] | 'all'; count?: number }
  | { kind: 'orthographe'; count?: number }
  | { kind: 'calcul'; levels?: CalcLevel[]; count?: number }
  | { kind: 'classement'; set: RankingSet; count?: number; spread?: Spread }
  | { kind: 'comparaison'; set: PairSet; count?: number }
  | { kind: 'juste-prix'; count?: number }

/** « Changer » un seul élément ; `current` = ce qui est déjà dans le formulaire (jamais re-tiré). */
export type ReplaceRequest =
  | { kind: 'drapeau'; current: string[] }
  /** `pick` : l'objet choisi dans la recherche (nom exact de la base) au lieu d'un tirage. */
  | { kind: 'juste-prix'; current: string[]; pick?: string }
  /** `pick` : la personne choisie dans la recherche (nom exact de la base) au lieu d'un tirage. */
  | { kind: 'visages'; categories: PeopleCategory[] | 'all'; current: string[]; replace?: string; pick?: string }
  | { kind: 'orthographe'; current: string[]; index: number; pick?: string }
  /**
   * Jeu d'origine (`set`) connu seulement juste après « Générer » ; une question rouverte n'a que son unité :
   * on tire alors parmi tous les jeux de la même unité.
   */
  | { kind: 'classement'; set?: RankingSet; unit?: string; current: { name: string; value: number }[]; index: number }
  | { kind: 'comparaison'; set?: PairSet; unit?: string; current: string[] }
  /** Le jeu du raciste : un autre pongiste ; `current` = noms déjà dans le formulaire. */
  | { kind: 'raciste'; current: string[]; pick?: string }
  /** Comparaison, classement : l'élément choisi dans la recherche par nom (nom exact de la base), photo copiée. */
  /** `outside` : élément pris ailleurs dans la base (autre unité) : nom, photo et lien seulement, valeur à taper. */
  | { kind: 'mesure'; pick: string; outside?: boolean } & MeasureScope

export type ReplaceResult =
  | { countryCode: string; country: string }
  | { name: string; image: string; price: number }
  | { name: string; image: string }
  | { word: string; def: string }
  | ClassementItem
  | { a: ComparaisonItem; b: ComparaisonItem }
  /** `mesure` : l'élément choisi, avec l'anecdote du record s'il en a une et l'unité de sa valeur. */
  | (ComparaisonItem & { anecdote?: string; unit?: string })
  | RacisteContent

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

/** `maxPerKind` : classements « WTF », au plus N éléments d'une même famille. */
/** `scale` : grandeur sur laquelle juger les écarts (l'ancienneté pour des années). */
type SetConfig = { prompt: string; unit: string; note?: string; maxPerKind?: number; scale?: Scale; pool: (r: RefDatasets) => Measured[] }
/**
 * Éléments d'un jeu de records. Notoriété (nombre de langues Wikipédia) élevée à `steep` : les pays ont tous
 * 220 à 430 langues, il faut une pente forte pour que la France sorte plus souvent que les Îles Marshall.
 */
const records = (set: RecordSet, steep = 1) => (r: RefDatasets): Measured[] => r.records.filter((x) => x.set === set).map((x) => ({
  id: x.id, name: x.name, value: x.value, source: x.source, image: x.image, kind: x.kind ?? set, ...(x.anecdote ? { anecdote: x.anecdote } : {}),
  ...(x.fame ? { weight: (x.fame / 100) ** steep } : {}),
}))
const prices = (r: RefDatasets): Measured[] => r.prices.map((p) => ({ id: p.id, name: p.name, value: p.price, source: p.source, image: p.image, kind: 'prix' }))
/** Poids « WTF » : les animaux de la base contre des machines et des objets. */
const poidsWtf = (r: RefDatasets): Measured[] => [
  ...r.animals.map((a) => ({ id: a.id, name: a.name, value: a.weightKg, source: a.source, image: a.image, kind: 'animal' })),
  ...records('poids')(r),
]
const FOOD_NOTE = 'Années de création les plus citées (plat, recette ou marque) : certaines histoires sont des légendes.'
const POP_NOTE = 'Populations arrondies, d’après Wikidata (chiffres des dernières années connues).'
const PRICE_RANK_NOTE = 'Prix indicatifs (moyennes constatées en France, 2025, ou dernière vente connue) : à ajuster si besoin.'

const RANKINGS: Record<RankingSet, SetConfig> = {
  'poids-wtf': { prompt: 'Du plus léger au plus lourd', unit: 'kg', maxPerKind: 3, pool: poidsWtf },
  vitesses: { prompt: 'Du plus lent au plus rapide', unit: 'km/h', maxPerKind: 3, pool: records('vitesses') },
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
  // Des années : l'unité « année » ne s'affiche pas à côté de la valeur (« 1889 », pas « 1889 année »).
  'nourriture-dates': { prompt: 'Du plus ancien au plus récent', unit: YEAR_UNIT, note: FOOD_NOTE, scale: yearAge, pool: records('nourriture') },
}
const PAIRS: Record<PairSet, SetConfig> = {
  hauteurs: {
    prompt: 'Lequel est le plus grand ?', unit: 'm',
    // Tailles au sens large : hauteur d'un monument ou d'un personnage, longueur d'un vaisseau ou d'un paquebot.
    pool: (r) => [...RANKINGS['monuments-hauteur'].pool(r), ...RANKINGS['fictifs-taille'].pool(r), ...records('longueurs')(r)],
  },
  poids: { prompt: 'Lequel est le plus lourd ?', unit: 'kg', pool: (r) => RANKINGS['animaux-poids'].pool(r) },
  'poids-wtf': { prompt: 'Lequel est le plus lourd ?', unit: 'kg', pool: poidsWtf },
  vitesses: { prompt: 'Lequel est le plus rapide ?', unit: 'km/h', pool: records('vitesses') },
  population: { prompt: 'Lequel est le plus peuplé ?', unit: 'habitants', note: POP_NOTE, pool: records('pays-population', 4) },
  prix: { prompt: 'Lequel coûte le plus cher ?', unit: '€', note: PRICE_RANK_NOTE, pool: prices },
}

const sameUnit = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Où chercher un élément mesuré : le jeu d'origine (comparaison ou classement) s'il est connu, sinon l'unité. */
export interface MeasureScope { pairSet?: PairSet; rankingSet?: RankingSet; unit?: string }

/**
 * Éléments mesurés où chercher pour une comparaison ou un classement : ceux du jeu d'origine s'il est connu (contenu généré),
 * sinon tous les jeux de la même unité (kg : animaux et objets lourds ; m : monuments, personnages, montagnes…).
 * Un même nom n'apparaît qu'une fois.
 */
export function measuredPool(ref: RefDatasets, o: MeasureScope): Measured[] {
  const configs = o.pairSet ? [PAIRS[o.pairSet]]
    : o.rankingSet ? [RANKINGS[o.rankingSet]]
    : o.unit?.trim() ? [...Object.values(PAIRS), ...Object.values(RANKINGS)].filter((c) => sameUnit(c.unit, o.unit!)) : []
  const seen = new Set<string>()
  return configs.flatMap((c) => c.pool(ref)).filter((m) => {
    const k = normalizeAnswer(m.name)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Recherche par nom pour l'éditeur de comparaison (rien n'est copié : miniature distante). */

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
  if (req.kind === 'calcul') {
    return checked('duel', { variant: 'calcul', lives: 3, calcs: pickCalcs({ levels: req.levels, count: req.count }, rand) })
  }

  if (req.kind === 'classement') {
    const cfg = RANKINGS[req.set]
    const pool = cfg.pool(ref)
    const items = pickRanking(pool, { count: req.count ?? RANKING_COUNT, exclude: ex.measured, spread: req.spread, maxPerKind: cfg.maxPerKind, scale: cfg.scale }, rand)
    const done = await withImages(items, (m) => m.image, (m) => m.name, copy,
      (exclude, i, current) => replaceInRanking(pool.filter((m) => !exclude.has(normalizeAnswer(m.name)) && !ex.measured.has(normalizeAnswer(m.name))), current, i, rand, cfg.scale))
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
  /** Élément choisi dans une recherche : par son nom exact (accents et casse ignorés). */
  const byName = <T extends { name: string }>(items: readonly T[], name: string, missing: string): T => {
    const found = items.find((x) => normalizeAnswer(x.name) === normalizeAnswer(name))
    if (!found) throw new NotEnoughError(missing)
    return found
  }
  const copyPicked = (url: string) => copy(url).catch(() => {
    throw new ImagesUnavailableError('L’image ne se copie pas : réessaie ou choisis-en un autre.')
  })
  if (req.kind === 'drapeau') {
    // Un pays absent de la banque et du formulaire ; le drapeau est importé par l'éditeur (comme à la saisie).
    const [c] = pickCountries(new Set([...ex.countries, ...req.current]), rand, 1)
    return { countryCode: c.code, country: c.name }
  }
  if (req.kind === 'raciste' && req.pick !== undefined) {
    const p = byName(ref.pongistes, req.pick, 'Pongiste introuvable dans la base.')
    return racisteContent(p, await copyPicked(p.image))
  }
  if (req.kind === 'raciste') {
    const draw = (extra: Set<string>) => pickPongistes(ref.pongistes, new Set([...ex.pongistes, ...norm(req.current), ...extra]), rand, 1)[0]
    const [{ item, path }] = await withImages([draw(new Set())], (p) => p.image, (p) => p.name, copy, draw)
    return racisteContent(item, path)
  }
  if (req.kind === 'mesure') {
    const wanted = normalizeAnswer(req.pick)
    const pool = req.outside ? allMeasured(ref) : measuredPool(ref, req.unit?.trim() ? { unit: req.unit } : req).map((m) => ({ ...m, unit: scopeUnit(req) }))
    const m = pool.find((x) => normalizeAnswer(x.name) === wanted)
    if (!m) throw new NotEnoughError('Élément introuvable dans la base.')
    return { ...rankItem(m), image: await copyPicked(m.image), unit: m.unit }
  }
  if (req.kind === 'juste-prix' && req.pick !== undefined) {
    const p = byName(ref.prices, req.pick, 'Objet introuvable dans la base.')
    return { name: p.name, image: await copyPicked(p.image), price: p.price }
  }
  if (req.kind === 'juste-prix') {
    const byName = new Map(ref.prices.map((p) => [normalizeAnswer(p.name), p.theme]))
    const themes = new Set(req.current.flatMap((n) => byName.get(normalizeAnswer(n)) ?? []))
    const draw = (extra: Set<string>) => pickPriceReplacement(ref.prices, { exclude: new Set([...ex.prices, ...norm(req.current), ...extra]), themes }, rand)
    const [{ item, path }] = await withImages([draw(new Set())], (p) => p.image, (p) => p.name, copy, draw)
    return { name: item.name, image: path, price: item.price }
  }
  if (req.kind === 'visages' && req.pick !== undefined) {
    const p = byName(ref.people, req.pick, 'Personne introuvable dans la base.')
    return { name: p.name, image: await copyPicked(p.image) }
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
  if (req.kind === 'orthographe' && req.pick !== undefined) {
    const w = ref.words.find((x) => normalizeAnswer(x.word) === normalizeAnswer(req.pick!))
    if (!w) throw new NotEnoughError('Mot introuvable dans la base.')
    return { word: w.word, def: w.def }
  }
  if (req.kind === 'orthographe') {
    const target = normalizeAnswer(req.current[req.index] ?? '')
    const level = ref.words.find((w) => normalizeAnswer(w.word) === target)?.level ?? 3
    const w = pickWordAt(ref.words, level, new Set([...ex.words, ...norm(req.current)]), rand)
    return { word: w.word, def: w.def }
  }
  if (req.kind === 'classement') {
    const pool = measuredPool(ref, { rankingSet: req.set, unit: req.unit }).filter((m) => !ex.measured.has(normalizeAnswer(m.name)))
    if (pool.length === 0) throw new NotEnoughError('Unité inconnue de la base : rien à proposer.')
    const current: Measured[] = req.current.map((c, i) => ({ id: `cur${i}`, name: c.name, value: c.value, source: '', image: '' }))
    // Écarts jugés comme au tirage : par ancienneté pour des années (jeu connu, ou question rouverte en « année »).
    const scale = req.set ? RANKINGS[req.set].scale : req.unit && sameUnit(req.unit, YEAR_UNIT) ? yearAge : undefined
    const draw = (extra: Set<string>) => replaceInRanking(pool.filter((m) => !extra.has(normalizeAnswer(m.name))), current, req.index, rand, scale)
    const [{ item, path }] = await withImages([draw(new Set())], (m) => m.image, (m) => m.name, copy, (extra) => draw(extra))
    return { id: itemId(rand, new Set()), ...rankItem(item), image: path }
  }
  const pool = measuredPool(ref, { pairSet: req.set, unit: req.unit })
  if (pool.length === 0) throw new NotEnoughError('Unité inconnue de la base : rien à proposer.')
  const [[a, b]] = pickPairs(pool, { count: 1, exclude: new Set([...ex.measured, ...norm(req.current)]) }, rand)
  const [pa, pb] = await withImages([a, b], (m) => m.image, (m) => m.name, copy, () => {
    throw new NotEnoughError('Une image ne se copie pas : réessaie.')
  })
  return { a: { ...strip(a), image: pa.path }, b: { ...strip(b), image: pb.path } }
}

/** Accès à la banque pour les générateurs qui créent directement des questions (tableaux de drapeaux, de têtes). */
export interface GenDb {
  listThemes: () => Promise<ThemeRow[]>
  createTheme: (name: string) => Promise<{ id: string }>
  saveQuestion: (input: { themeId: string; format: FormatId; content: unknown; points: number }) => Promise<{ id: string }>
}



/** « Remplir la réserve » : le jeu à générer (drapeaux, têtes, ou une demande « Générer » des autres jeux). */
export type ReserveRequest = { kind: 'drapeaux'; level?: FlagLevel } | { kind: 'raciste' } | GenerateRequest

/** Format des questions créées pour une demande de réserve. */
export function reserveFormat(r: ReserveRequest): FormatId {
  if (r.kind === 'visages' || r.kind === 'orthographe' || r.kind === 'calcul') return 'duel'
  return r.kind
}

/** Le contenu d'une question de réserve ; `deps.questions` contient déjà celles créées juste avant (jamais deux fois la même chose). */
async function reserveContent(r: ReserveRequest, deps: GenDeps): Promise<unknown> {
  const ex = bankExclusions(deps.questions)
  if (r.kind === 'drapeaux') {
    const [c] = pickCountries(ex.countries, deps.rand, 1, r.level)
    const flag = await deps.copy(flagSourceUrl(c.code)).catch(() => {
      throw new ImagesUnavailableError('Drapeaux indisponibles pour le moment, réessaie dans un instant.')
    })
    const content: DrapeauxContent = { countryCode: c.code, country: c.name, aliases: c.aliases, flagImage: flag }
    return content
  }
  if (r.kind === 'raciste') {
    const draw = (extra: Set<string>) => pickPongistes(deps.ref.pongistes, new Set([...ex.pongistes, ...extra]), deps.rand, 1)[0]
    const [{ item, path }] = await withImages([draw(new Set())], (p) => p.image, (p) => p.name, deps.copy, draw)
    return racisteContent(item, path)
  }
  return generateContent(r, deps)
}

/**
 * Crée `count` questions inédites dans le thème, enregistrées directement. Chacune écarte ce qui est déjà dans la banque,
 * tous thèmes confondus, et ce que les précédentes viennent de prendre. S'il n'y a plus assez d'inédits en route,
 * on garde ce qui est créé et on explique pourquoi on s'arrête.
 */
export async function fillReserve(
  req: { themeId: string; count: number; request: ReserveRequest }, deps: GenDeps & { db: GenDb },
): Promise<{ created: number; questions: QuestionRow[]; stopped?: string }> {
  const format = reserveFormat(req.request)
  const questions = [...deps.questions]
  const made: QuestionRow[] = []
  for (let i = 0; i < req.count; i++) {
    let content: unknown
    try {
      content = await reserveContent(req.request, { ...deps, questions })
    } catch (e) {
      if (made.length > 0 && (e instanceof NotEnoughError || e instanceof ImagesUnavailableError)) return { created: made.length, questions: made, stopped: e.message }
      throw e
    }
    // Drapeaux : 2 points pour les très difficiles ; 1 point ailleurs.
    const points = format === 'drapeaux' ? flagPointsOf(content) : 1
    const { id } = await deps.db.saveQuestion({ themeId: req.themeId, format, content, points })
    const row: QuestionRow = { id, themeId: req.themeId, format, content, points }
    questions.push(row)
    made.push(row)
  }
  return { created: made.length, questions: made }
}

/** Ce qu'on peut chercher par nom dans la base, depuis les éditeurs. */
export type SearchKind = 'mesure' | 'visage' | 'mot' | 'pongiste' | 'prix'
/**
 * `outside` : trouvé ailleurs dans la base (autre unité que la question) : sa valeur ne sert pas, elle est à taper.
 * `used` : déjà dans une autre question de la banque (on peut le prendre quand même, mais la question ne sera plus inédite).
 */
export interface SearchResult { name: string; detail: string; image?: string; outside?: boolean; used?: boolean }

/** Unité d'une recherche de mesure : celle du jeu d'origine, sinon celle de la question. */
const scopeUnit = (scope: MeasureScope) =>
  scope.pairSet ? PAIRS[scope.pairSet].unit : scope.rankingSet ? RANKINGS[scope.rankingSet].unit : scope.unit?.trim() ?? ''

/** Tous les éléments mesurés de la base, chacun avec son unité (un même nom peut exister en kg et en m). */
function allMeasured(ref: RefDatasets): (Measured & { unit: string })[] {
  const seen = new Set<string>()
  return [...Object.values(PAIRS), ...Object.values(RANKINGS)].flatMap((c) => c.pool(ref).map((m) => ({ ...m, unit: c.unit })))
    .filter((m) => {
      const k = `${normalizeAnswer(m.name)}|${m.unit}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
}
/** Résultats « ailleurs dans la base » ajoutés après ceux de la bonne unité. */
const OUTSIDE_LIMIT = 5

const fmtValue = (v: number, unit: string) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(v)}${unit ? ` ${unit}` : ''}`

/** Recherche par nom pour les éditeurs (rien n'est copié : miniature distante, détail lisible). */
export function searchReference(
  ref: RefDatasets, kind: SearchKind, query: string, scope: MeasureScope = {}, limit = 8, bank?: BankExclusions,
): SearchResult[] {
  const taken = !bank ? null
    : kind === 'mesure' ? bank.measured : kind === 'visage' ? bank.faces : kind === 'mot' ? bank.words : kind === 'pongiste' ? bank.pongistes : bank.prices
  const mark = (r: SearchResult): SearchResult => (taken?.has(normalizeAnswer(r.name)) ? { ...r, used: true } : r)
  return searchRaw(ref, kind, query, scope, limit).map(mark)
}

function searchRaw(ref: RefDatasets, kind: SearchKind, query: string, scope: MeasureScope, limit: number): SearchResult[] {
  if (kind === 'mesure') {
    // D'abord la bonne unité ; puis le reste de la base (un personnage fictif n'a qu'une taille, pas de poids) :
    // on en garde le nom, la photo et le lien, la valeur est à taper.
    // Unité connue : tous les jeux de cette unité (dans une question « longueurs », la tour Eiffel des monuments
    // sort aussi) ; sinon le jeu d'origine.
    const unit = scopeUnit(scope)
    const pool = measuredPool(ref, scope.unit?.trim() ? { unit: scope.unit } : scope)
    const inPool = new Set(pool.map((m) => normalizeAnswer(m.name)))
    const inside = searchByName(pool, query, limit)
    // Ailleurs : ni dans le jeu cherché, ni de la même unité (un élément en kg d'un autre jeu servirait tel quel, mais
    // on reste dans le périmètre de la question) ; un même nom une seule fois.
    const outside = searchByName(allMeasured(ref).filter((m) => !inPool.has(normalizeAnswer(m.name)) && !sameUnit(m.unit, unit)), query, limit)
      .filter((m, i, xs) => xs.findIndex((x) => normalizeAnswer(x.name) === normalizeAnswer(m.name)) === i)
      .slice(0, OUTSIDE_LIMIT)
    return [
      ...inside.map((m) => ({ name: m.name, detail: fmtValue(m.value, unit), image: m.image })),
      ...outside.map((m) => ({ name: m.name, detail: fmtValue(m.value, m.unit), image: m.image, outside: true })),
    ]
  }
  if (kind === 'visage') {
    return searchByName(ref.people, query, limit).map((p) => ({ name: p.name, detail: PEOPLE_CATEGORY_LABELS[p.category], image: p.image }))
  }
  if (kind === 'mot') {
    return searchByName(ref.words.map((w) => ({ ...w, name: w.word })), query, limit).map((w) => ({ name: w.word, detail: w.def }))
  }
  if (kind === 'pongiste') {
    return searchByName(ref.pongistes, query, limit).map((p) => ({ name: p.name, detail: teamCountry(p.countryCode)?.name ?? p.countryCode, image: p.image }))
  }
  return searchByName(ref.prices, query, limit).map((p) => ({ name: p.name, detail: fmtValue(p.price, '€'), image: p.image }))
}
