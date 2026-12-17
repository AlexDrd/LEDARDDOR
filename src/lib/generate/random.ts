/** Aléa injectable : `Math.random` en production, `seeded(n)` dans les tests. */
export type Rand = () => number

/** La base de référence ne suffit plus (tout est déjà dans la banque) : message affiché tel quel. */
export class NotEnoughError extends Error {}
/** Images de la base momentanément impossibles à copier (Wikimedia, flagcdn lents ou saturés). */
export class ImagesUnavailableError extends Error {}

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function seeded(seed: number): Rand {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Bouton « Mélanger » : les éléments `filled` dans un nouvel ordre (toujours différent s'il y en a au moins deux),
 * les autres (cases vides) à la fin, dans leur ordre.
 */
export function reshuffle<T>(items: readonly T[], filled: (x: T) => boolean, rand: Rand): T[] {
  const full = items.filter(filled)
  const empty = items.filter((x) => !filled(x))
  if (full.length < 2) return [...full, ...empty]
  let out = shuffle(full, rand)
  for (let i = 0; i < 5 && out.every((x, k) => x === full[k]); i++) out = shuffle(full, rand)
  // Aléa malchanceux : on décale d'un cran (l'ordre change forcément).
  if (out.every((x, k) => x === full[k])) out = [...full.slice(1), full[0]]
  return [...out, ...empty]
}

/** Tous les éléments dans un ordre aléatoire pondéré (les plus lourds sortent plus tôt) — Efraimidis-Spirakis. */
export function weightedOrder<T>(items: readonly T[], weight: (t: T) => number, rand: Rand): T[] {
  return items
    .map((t) => ({ t, k: Math.pow(rand() || Number.MIN_VALUE, 1 / Math.max(weight(t), 1e-9)) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.t)
}

/** `n` éléments tirés sans remise, pondérés. */
export function weightedSample<T>(items: readonly T[], n: number, weight: (t: T) => number, rand: Rand): T[] {
  return weightedOrder(items, weight, rand).slice(0, n)
}
