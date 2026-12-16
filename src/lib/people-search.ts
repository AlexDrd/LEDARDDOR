import type { PeopleCategory, RefPerson } from '@/data/reference/types'
import { normalizeAnswer } from '@/lib/matching'

/** Personnages dessinés : pas de vrai visage, inutiles pour un Swap Face. */
const DRAWN: readonly PeopleCategory[] = ['manga', 'jeu-video', 'dessin-anime']

/**
 * Clé phonétique française (simplifiée) d'un mot : deux orthographes qui se prononcent pareil ont la même clé
 * (« Giroud » / « Jirou », « Philippe » / « Filipe », « Cédric » / « Sedrik », « Dujardain » / « Dujardin »).
 */
export function phonetic(word: string): string {
  let w = normalizeAnswer(word).replace(/[^a-z]/g, '')
  const rules: [RegExp, string][] = [
    [/ph/g, 'f'], [/gn/g, 'n'], [/qu/g, 'k'], [/ck/g, 'k'], [/sch|sh/g, 'ch'], [/th/g, 't'],
    [/c(?=[eiy])/g, 's'], [/c/g, 'k'], [/gu(?=[eiy])/g, 'g'], [/g(?=[eiy])/g, 'j'], [/x/g, 'ks'], [/w/g, 'v'], [/y/g, 'i'], [/z/g, 's'],
    [/(?<!c)h/g, ''], [/[ae]i[nm](?![aeiou])/g, 'in'], [/eau|au/g, 'o'], [/ai|ei/g, 'e'], [/ou/g, 'u'],
    [/[ae][nm](?![aeiou])/g, 'an'], [/o[nm](?![aeiou])/g, 'on'], [/[iu][nm](?![aeiou])/g, 'in'],
    [/tion/g, 'sion'], [/(.)\1+/g, '$1'],
  ]
  for (const [re, to] of rules) w = w.replace(re, to)
  // Lettres finales muettes (« Giroud », « Dupont », « Thomas ») : le e final, puis une consonne muette ; pas sur un mot très court.
  if (w.length > 3) w = w.replace(/e$/, '')
  if (w.length > 3) w = w.replace(/[sdtxp]$/, '')
  return w
}

/** Distance de Damerau-Levenshtein (fautes de frappe : lettre fausse, en trop, en moins, inversée). */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[a.length][b.length]
}

/** Fautes tolérées selon la longueur de ce qu'on a tapé : aucune avant 4 lettres. */
const allowed = (len: number) => (len < 4 ? 0 : len < 7 ? 1 : 2)

/** Faute la plus faible entre `t` et le début de `w` (on peut n'avoir tapé que le début du mot). */
function prefixDistance(t: string, w: string): number {
  let best = Infinity
  for (let k = Math.max(1, t.length - 1); k <= Math.min(w.length, t.length + 1); k++) best = Math.min(best, distance(t, w.slice(0, k)))
  return best
}

/**
 * Coût d'un mot tapé face aux mots du nom (plus petit = meilleur ; Infinity = aucun rapport) :
 * 0 début de mot · 1 lettres présentes au milieu · 2 même prononciation · 2 + fautes : orthographe approchée.
 */
function tokenCost({ t, tSound }: Typed, words: readonly string[], sounds: readonly string[]): number {
  let best = Infinity
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    if (w.startsWith(t)) return 0
    if (t.length >= 3 && w.includes(t)) best = Math.min(best, 1)
    // Clé courte : prononciation identique seulement (sinon « mé » attraperait Messi, Mélenchon…).
    if (tSound.length >= 2 && (tSound.length >= 3 ? sounds[i].startsWith(tSound) : sounds[i] === tSound)) best = Math.min(best, 2)
    const max = allowed(t.length)
    // Faute de frappe : calcul coûteux, seulement si le début concorde (première ou deuxième lettre).
    if (max > 0 && best > 2 && (w[0] === t[0] || w[1] === t[1])) {
      const e = prefixDistance(t, w)
      if (e <= max) best = Math.min(best, 2 + e)
    }
  }
  return best
}

type Typed = { t: string; tSound: string }
type Indexed = { p: RefPerson; name: string; words: string[]; sounds: string[] }
const indexes = new WeakMap<readonly RefPerson[], Indexed[]>()

/** Noms normalisés et clés phonétiques, calculés une fois par base (la recherche tourne à chaque frappe). */
function indexOf(people: readonly RefPerson[]): Indexed[] {
  let idx = indexes.get(people)
  if (!idx) {
    idx = people.filter((p) => !DRAWN.includes(p.category)).map((p) => {
      const name = normalizeAnswer(p.name)
      const words = name.split(' ')
      return { p, name, words, sounds: words.map(phonetic) }
    })
    indexes.set(people, idx)
  }
  return idx
}

/**
 * Recherche intelligente pendant la frappe dans la base de personnes, dans n'importe quel ordre de mots,
 * accents et traits d'union ignorés : début de mot (« oliv gir »), lettres présentes (« rou »), même prononciation
 * (« jirou »), fautes de frappe (« oliver », « zidanne »). Ordre : le plus exact d'abord, puis les plus connus en France.
 */
export function searchRefPeople(people: readonly RefPerson[], query: string, limit = 6): RefPerson[] {
  const q = normalizeAnswer(query)
  // Prononciation de chaque mot tapé : calculée une fois, pas pour chacune des milliers de personnes.
  const typed: Typed[] = q.split(' ').filter(Boolean).map((t) => ({ t, tSound: t.length >= 2 ? phonetic(t) : '' }))
  if (typed.length === 0) return []
  const found: { p: RefPerson; cost: number }[] = []
  for (const x of indexOf(people)) {
    let cost = x.name.startsWith(q) ? -1 : 0
    for (const t of typed) {
      cost += tokenCost(t, x.words, x.sounds)
      if (cost === Infinity) break
    }
    if (cost !== Infinity) found.push({ p: x.p, cost })
  }
  return found
    .sort((a, b) => a.cost - b.cost || (b.p.views ?? 0) - (a.p.views ?? 0) || b.p.fame - a.p.fame)
    .slice(0, limit)
    .map(({ p }) => p)
}
