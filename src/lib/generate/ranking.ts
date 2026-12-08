import { normalizeAnswer } from '@/lib/matching'
import { NotEnoughError, weightedOrder, type Rand } from './random'

/**
 * Élément chiffré de la base (animal, monument, personnage fictif) ; `kind` = jeu de données d'origine,
 * `weight` = notoriété (les plus connus sortent plus souvent ; 1 par défaut).
 */
export interface Measured { id: string; name: string; value: number; source: string; image: string; kind?: string; weight?: number; anecdote?: string }

/** Ordre de tirage : pondéré par la notoriété au carré. */
export const byFame = (m: Measured) => (m.weight ?? 1) ** 2

/** Écart minimal entre deux valeurs d'un classement : jamais d'égalité ni de quasi-égalité. */
export const MIN_RATIO = 1.1
const ratio = (a: number, b: number) => Math.max(a, b) / Math.min(a, b)
const spaced = (v: number, others: readonly Measured[]) => others.every((o) => ratio(v, o.value) >= MIN_RATIO)
const key = (m: Measured) => normalizeAnswer(m.name)

/** Classement : `count` éléments (5 par défaut ; l'atelier en demande 8) bien écartés, triés par valeur croissante. */
export function pickRanking(pool: readonly Measured[], o: { count?: number; exclude: ReadonlySet<string> }, rand: Rand): Measured[] {
  const count = o.count ?? 5
  const candidates = pool.filter((m) => !o.exclude.has(key(m)))
  for (let attempt = 0; attempt < 50; attempt++) {
    const chosen: Measured[] = []
    for (const m of weightedOrder(candidates, byFame, rand)) {
      if (chosen.length === count) break
      if (spaced(m.value, chosen) && !chosen.some((c) => key(c) === key(m))) chosen.push(m)
    }
    if (chosen.length === count) return chosen.sort((a, b) => a.value - b.value)
  }
  throw new NotEnoughError('Plus assez d’éléments inédits pour un classement.')
}

/** « Changer » : remplace `current[index]` par un élément inédit qui reste bien écarté des autres. */
export function replaceInRanking(pool: readonly Measured[], current: readonly Measured[], index: number, rand: Rand): Measured {
  const others = current.filter((_, i) => i !== index)
  const taken = new Set(current.map(key))
  const options = pool.filter((m) => !taken.has(key(m)) && spaced(m.value, others))
  if (options.length === 0) throw new NotEnoughError('Aucun autre élément ne convient à ce classement.')
  return weightedOrder(options, byFame, rand)[0]
}
