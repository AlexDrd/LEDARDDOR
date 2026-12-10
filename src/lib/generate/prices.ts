import type { RefPrice } from '@/data/reference/types'
import { normalizeAnswer } from '@/lib/matching'
import { NotEnoughError, shuffle, type Rand } from './random'
import { searchByName } from './search'

const fresh = (prices: readonly RefPrice[], exclude: ReadonlySet<string>) => prices.filter((p) => !exclude.has(normalizeAnswer(p.name)))

/** Juste Prix : `count` objets (4 par défaut), de thèmes différents tant que possible (un yacht, un kebab, un alpaga…). */
export function pickPrices(prices: readonly RefPrice[], o: { count?: number; exclude: ReadonlySet<string> }, rand: Rand): RefPrice[] {
  const count = o.count ?? 4
  const pool = shuffle(fresh(prices, o.exclude), rand)
  if (pool.length < count) throw new NotEnoughError(`Plus assez d’objets inédits (${pool.length} pour ${count}).`)
  const out: RefPrice[] = []
  const themes = new Set<string>()
  for (const p of pool) if (out.length < count && !themes.has(p.theme)) { out.push(p); themes.add(p.theme) }
  for (const p of pool) if (out.length < count && !out.includes(p)) out.push(p)
  return out
}

/** « Changer » : un objet inédit, d'un thème absent du ticket si possible. */
export function pickPriceReplacement(prices: readonly RefPrice[], o: { exclude: ReadonlySet<string>; themes: ReadonlySet<string> }, rand: Rand): RefPrice {
  const pool = shuffle(fresh(prices, o.exclude), rand)
  const p = pool.find((x) => !o.themes.has(x.theme)) ?? pool[0]
  if (!p) throw new NotEnoughError('Plus d’objets inédits.')
  return p
}

/** Recherche dans la base du Juste Prix (voir `searchByName`). */
export function searchPrices(prices: readonly RefPrice[], query: string, limit = 8): RefPrice[] {
  return searchByName(prices, query, limit)
}
