import { normalizeAnswer } from '@/lib/matching'
import { NotEnoughError, weightedOrder, type Rand } from './random'
import { byFame, type Measured } from './ranking'

/** Paires « proches mais pas égales » : la plus grande vaut entre 1,1 et 1,5 fois la plus petite. */
export const PAIR_MIN = 1.1
export const PAIR_MAX = 1.5
const key = (m: Measured) => normalizeAnswer(m.name)
const close = (a: Measured, b: Measured) => {
  const r = Math.max(a.value, b.value) / Math.min(a.value, b.value)
  return r >= PAIR_MIN && r <= PAIR_MAX
}

/**
 * Comparaison : `count` paires (5 par défaut). Deux passes : d'abord seulement des paires entre jeux différents
 * (monument contre personnage fictif), puis, s'il en manque, des paires du même jeu.
 */
export function pickPairs(pool: readonly Measured[], o: { count?: number; exclude: ReadonlySet<string> }, rand: Rand): [Measured, Measured][] {
  const count = o.count ?? 5
  const used = new Set(o.exclude)
  const out: [Measured, Measured][] = []
  const order = weightedOrder(pool, byFame, rand)
  for (const mixedOnly of [true, false]) {
    for (const a of order) {
      if (out.length === count) break
      if (used.has(key(a))) continue
      const options = pool.filter((b) => b !== a && !used.has(key(b)) && key(b) !== key(a) && close(a, b)
        && (!mixedOnly || (b.kind !== undefined && a.kind !== undefined && b.kind !== a.kind)))
      if (options.length === 0) continue
      const b = weightedOrder(options, byFame, rand)[0]
      used.add(key(a)).add(key(b))
      out.push(rand() < 0.5 ? [a, b] : [b, a])
    }
  }
  if (out.length < count) throw new NotEnoughError('Plus assez de paires inédites.')
  return out
}
