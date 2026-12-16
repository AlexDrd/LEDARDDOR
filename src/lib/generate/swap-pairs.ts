import type { PeopleCategory, RefPerson } from '@/data/reference/types'
import { normalizeAnswer } from '@/lib/matching'
import { splitFullName } from '@/lib/person-name'
import { weightedOrder, type Rand } from './random'

/** Familles de vraies personnes (pas de personnages dessinés : un échange de visage n'y marche pas). */
export const SWAP_CATEGORIES = ['cinema', 'musique', 'sport', 'tele', 'politique', 'histoire', 'aventure'] as const satisfies readonly PeopleCategory[]
export type SwapCategory = (typeof SWAP_CATEGORIES)[number]

/**
 * Une personne proposée : prénom et nom séparés comme dans le formulaire, photo de la base (distante)
 * et son nom de fichier Wikimedia (`file`), pour retrouver et ouvrir la même photo dans la recherche de l'éditeur.
 */
export interface SwapPerson { name: string; first: string; last: string; image: string; file: string | null; category: SwapCategory }

/** Nom de fichier d'une image Wikimedia Commons (« …/commons/thumb/7/76/Nom.jpg/960px-Nom.jpg » → « Nom.jpg »). */
export function commonsFile(url: string): string | null {
  const m = /\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/.exec(url)
  if (!m) return null
  try { return decodeURIComponent(m[1]) } catch { return null }
}

/** Nom utilisable : un prénom et un nom (2 ou 3 mots), sans parenthèse, chiffre ni initiale (« Louis XIV », « Madonna », « J. K. Rowling » écartés). */
function asSwapPerson(p: RefPerson): SwapPerson | null {
  if (!(SWAP_CATEGORIES as readonly string[]).includes(p.category)) return null
  if (/[()\d,.]/.test(p.name) || /\b[IVX]+$/.test(p.name)) return null
  const words = p.name.trim().split(/\s+/)
  if (words.length < 2 || words.length > 3) return null
  const { first, last } = splitFullName(p.name)
  return { name: p.name, first, last, image: p.image, file: commonsFile(p.image), category: p.category as SwapCategory }
}

/**
 * Tirage des Swap Face, pour un public français : surtout des vivants (un visage échangé parle quand on connaît
 * la tête d'aujourd'hui) connus en France, Français en tête, mêlés à des vedettes étrangères très connues.
 * La notoriété est celle en France : visites quotidiennes de l'article du Wikipédia français (`views`),
 * plafonnées à VIEWS_CAP (un pic d'actualité ne doit pas tout écraser), élevées à VIEWS_POWER (les très connus dominent).
 * - Français : × FRENCH_BOOST.
 * - Mort très très connu (au moins DEAD_VIEWS visites par jour : de Gaulle, Johnny, Michael Jackson…) : possible mais rare.
 * - Autre mort : dernier recours seulement (une famille qui n'a qu'eux).
 */
export const VIEWS_CAP = 6000
export const VIEWS_POWER = 2
export const FRENCH_BOOST = 1.2
export const DEAD_VIEWS = 1400
export const DEAD_FACTOR = 0.03
const LAST_RESORT = 1e-9

/** Poids d'une personne dans le tirage des duos. */
export function swapWeight(p: Pick<RefPerson, 'views' | 'dead' | 'fr'>): number {
  const views = p.views ?? 0
  const weight = (Math.min(views, VIEWS_CAP) * (p.fr ? FRENCH_BOOST : 1)) ** VIEWS_POWER
  if (!p.dead) return weight
  return weight * (views >= DEAD_VIEWS ? DEAD_FACTOR : LAST_RESORT)
}

/**
 * Duos pour un Swap Face : avec « Toutes », deux célébrités de familles différentes (cinéma avec politique, sport…) ;
 * avec une famille choisie, deux de cette famille. Tirées selon swapWeight (vivants connus en France, Français d'abord),
 * sans prénom ni nom en commun, et sans personne déjà dans un Swap Face de la banque.
 */
export function pickSwapPairs(
  people: readonly RefPerson[],
  o: { categories: readonly SwapCategory[] | 'all'; exclude: ReadonlySet<string>; count?: number },
  rand: Rand,
): [SwapPerson, SwapPerson][] {
  const count = o.count ?? 6
  const pool = people.flatMap((p) => {
    const s = asSwapPerson(p)
    if (!s || (o.categories !== 'all' && !o.categories.includes(s.category)) || o.exclude.has(normalizeAnswer(p.name))) return []
    return [{ s, weight: swapWeight(p) }]
  })
  const ordered = weightedOrder(pool, (x) => x.weight, rand).map((x) => x.s)
  // Mélange des familles avec « Toutes », s'il y en a au moins deux à mélanger.
  const mix = (o.categories === 'all' || o.categories.length > 1) && new Set(ordered.map((x) => x.category)).size > 1
  const used = new Set<SwapPerson>()
  const pairs: [SwapPerson, SwapPerson][] = []
  const differ = (a: SwapPerson, b: SwapPerson) =>
    normalizeAnswer(a.first) !== normalizeAnswer(b.first) && normalizeAnswer(a.last) !== normalizeAnswer(b.last)
  for (const a of ordered) {
    if (pairs.length >= count) break
    if (used.has(a)) continue
    const free = (x: SwapPerson) => x !== a && !used.has(x) && differ(a, x)
    // « Toutes » : un partenaire d'une autre famille (une actrice avec un président…) ; une famille choisie : de cette famille.
    const b = ordered.find((x) => free(x) && (mix ? x.category !== a.category : x.category === a.category))
    if (!b) continue
    used.add(a)
    used.add(b)
    pairs.push([a, b])
  }
  return pairs
}
