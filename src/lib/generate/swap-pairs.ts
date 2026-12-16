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
 * la tête d'aujourd'hui) et surtout des Français, mêlés à des vedettes étrangères très connues.
 * - Français : notoriété × FRENCH_BOOST (le nombre de langues Wikipédia les sous-estime face aux stars mondiales).
 * - Mort très très connu (DEAD_FAMOUS langues, ou une icône française d'ICONIC_FR) : possible mais rare.
 * - Autre mort : dernier recours seulement (une famille qui n'a qu'eux).
 */
export const FRENCH_BOOST = 2.5
export const DEAD_FAMOUS = 200
export const DEAD_FACTOR = 0.02
const LAST_RESORT = 1e-9
/** Morts que tout le public français reconnaît, mais peu traduits à l'étranger (moins de DEAD_FAMOUS langues). */
export const ICONIC_FR = new Set([
  'Johnny Hallyday', 'Édith Piaf', 'Coluche', 'Louis de Funès', 'Jean-Paul Belmondo', 'Alain Delon', 'Serge Gainsbourg',
  'Charles Aznavour', 'Jacques Brel', 'Dalida', 'Bourvil', 'Jean Gabin', 'Lino Ventura',
  'Jacques Chirac', 'François Mitterrand', 'Charles de Gaulle', 'Simone Veil', 'Gaspard Ulliel',
  'Annie Girardot', 'Romy Schneider', 'France Gall', 'Georges Brassens',
].map(normalizeAnswer))

/** Poids d'une personne dans le tirage des duos. */
export function swapWeight(p: Pick<RefPerson, 'name' | 'fame' | 'dead' | 'fr'>): number {
  const weight = (p.fame * (p.fr ? FRENCH_BOOST : 1)) ** 4
  if (!p.dead) return weight
  const famous = p.fame >= DEAD_FAMOUS || ICONIC_FR.has(normalizeAnswer(p.name))
  return weight * (famous ? DEAD_FACTOR : LAST_RESORT)
}

/**
 * Duos pour un Swap Face : deux célébrités de la même famille (cinéma avec cinéma…), tirées selon la notoriété puissance 4
 * (les très connus dominent, comme pour les visages du Duel), pondérée par swapWeight (vivants et Français d'abord),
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
  const used = new Set<SwapPerson>()
  const pairs: [SwapPerson, SwapPerson][] = []
  const differ = (a: SwapPerson, b: SwapPerson) =>
    normalizeAnswer(a.first) !== normalizeAnswer(b.first) && normalizeAnswer(a.last) !== normalizeAnswer(b.last)
  for (const a of ordered) {
    if (pairs.length >= count) break
    if (used.has(a)) continue
    const b = ordered.find((x) => x !== a && !used.has(x) && x.category === a.category && differ(a, x))
    if (!b) continue
    used.add(a)
    used.add(b)
    pairs.push([a, b])
  }
  return pairs
}
