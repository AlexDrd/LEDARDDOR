import type { RefWord } from '@/data/reference/types'
import { normalizeAnswer } from '@/lib/matching'
import { NotEnoughError, shuffle, type Rand } from './random'

const fresh = (words: readonly RefWord[], exclude: ReadonlySet<string>) => words.filter((w) => !exclude.has(normalizeAnswer(w.word)))

/** Concours d'orthographe : `count` mots (20 par défaut) répartis sur les 5 niveaux, du plus simple au plus dur. */
export function pickWords(words: readonly RefWord[], o: { count?: number; exclude: ReadonlySet<string> }, rand: Rand): RefWord[] {
  const count = o.count ?? 20
  const base = Math.floor(count / 5)
  const extra = count % 5
  const pool = fresh(words, o.exclude)
  const out: RefWord[] = []
  for (let level = 1; level <= 5; level++) {
    const k = base + (level > 5 - extra ? 1 : 0)
    const candidates = pool.filter((w) => w.level === level)
    if (candidates.length < k) throw new NotEnoughError(`Plus assez de mots inédits de niveau ${level}.`)
    out.push(...shuffle(candidates, rand).slice(0, k))
  }
  return out
}

/** Égalité en direct : `count` mots (5 par défaut) de niveau ≥ `fromLevel`, triés par difficulté croissante. */
export function pickHarderWords(words: readonly RefWord[], o: { fromLevel: number; count?: number; exclude: ReadonlySet<string> }, rand: Rand): RefWord[] {
  const count = o.count ?? 5
  const fresh_ = fresh(words, o.exclude)
  // Strictement plus difficile si possible (niveau suivant et au-delà), sinon au moins aussi difficile.
  const harder = fresh_.filter((w) => w.level >= Math.min(o.fromLevel + 1, 5))
  const pool = harder.length >= count ? harder : fresh_.filter((w) => w.level >= Math.min(o.fromLevel, 5))
  if (pool.length < count) throw new NotEnoughError('Plus de mots difficiles inédits.')
  return shuffle(pool, rand).slice(0, count).sort((a, b) => a.level - b.level)
}

/** « Changer » : un mot inédit du même niveau. */
export function pickWordAt(words: readonly RefWord[], level: number, exclude: ReadonlySet<string>, rand: Rand): RefWord {
  const pool = fresh(words, exclude).filter((w) => w.level === level)
  if (pool.length === 0) throw new NotEnoughError(`Plus de mots inédits de niveau ${level}.`)
  return shuffle(pool, rand)[0]
}
