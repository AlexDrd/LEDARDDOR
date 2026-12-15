import { normalizeAnswer } from '@/lib/matching'
import { NotEnoughError, weightedOrder, type Rand } from './random'

/**
 * Élément chiffré de la base (animal, monument, record…) ; `kind` = famille (animal, véhicule, objet…),
 * `weight` = notoriété (les plus connus sortent plus souvent ; 1 par défaut), `anecdote` = détenteur, date.
 */
export interface Measured { id: string; name: string; value: number; source: string; image: string; kind?: string; weight?: number; anecdote?: string }

/** Ordre de tirage : pondéré par la notoriété au carré. */
export const byFame = (m: Measured) => (m.weight ?? 1) ** 2

/** Écart minimal entre deux valeurs d'un classement : jamais d'égalité ni de quasi-égalité. */
export const MIN_RATIO = 1.1
/** Classement « serré » : toutes les valeurs tiennent dans un facteur 4 (pour piéger). */
export const TIGHT_BAND = 4
/** Classement « très éloigné » : chaque valeur vaut au moins 1,6 fois la précédente. */
export const WIDE_RATIO = 1.6

/** Écarts voulus : `surprise` tire au sort (serré, libre ou très éloigné) à chaque classement. */
export type Spread = 'surprise' | 'serre' | 'large'
export interface RankingOptions {
  count?: number
  exclude: ReadonlySet<string>
  spread?: Spread
  /** Au plus N éléments de la même famille (`kind`) : force le mélange animaux / machines / objets. */
  maxPerKind?: number
  /** Grandeur sur laquelle juger les écarts (par défaut la valeur) : l'ancienneté pour des années, voir `yearAge`. */
  scale?: Scale
}

/** Grandeur positive comparée par rapports (écarts, fourchettes) à la place de la valeur brute. */
export type Scale = (value: number) => number
const identity: Scale = (v) => v
/** Années comparées par ancienneté : 1987 et 1990 sont aussi proches que 1700 et 1720 (comptée depuis 2030 : jamais nulle). */
export const yearAge: Scale = (year) => Math.max(1, 2030 - year)

/** Une tentative de tirage : valeurs dans un facteur `band` (si donné), voisins écartés d'au moins `ratio`. */
type Mode = { band?: number; ratio: number }
const SERRE: Mode[] = [{ band: TIGHT_BAND, ratio: MIN_RATIO }, { band: 10, ratio: MIN_RATIO }]
const LIBRE: Mode[] = [{ ratio: MIN_RATIO }]
const LARGE: Mode[] = [{ ratio: WIDE_RATIO }, { ratio: 1.3 }]

const ratio = (a: number, b: number) => Math.max(a, b) / Math.min(a, b)
const spaced = (v: number, others: readonly Measured[], r = MIN_RATIO, sc: Scale = identity) => others.every((o) => ratio(sc(v), sc(o.value)) >= r)
const key = (m: Measured) => normalizeAnswer(m.name)

function modesFor(spread: Spread, rand: Rand): Mode[] {
  const s = spread === 'surprise' ? (['serre', 'serre', 'libre', 'large', 'large'] as const)[Math.floor(rand() * 5)] : spread
  // Toujours le tirage libre en dernier recours : une base trop clairsemée pour « serré » donne quand même un classement.
  return s === 'serre' ? [...SERRE, ...LIBRE] : s === 'large' ? [...LARGE, ...LIBRE] : LIBRE
}

/** Classement : `count` éléments (5 par défaut ; l'atelier en demande 8) bien écartés, triés par valeur croissante. */
export function pickRanking(pool: readonly Measured[], o: RankingOptions, rand: Rand): Measured[] {
  const count = o.count ?? 5
  const sc = o.scale ?? identity
  const candidates = pool.filter((m) => !o.exclude.has(key(m)))
  // Le mélange de familles passe avant les écarts ; sans assez de familles, dernier essai sans plafond.
  const plans = [...modesFor(o.spread ?? 'surprise', rand).map((mode) => ({ mode, cap: o.maxPerKind })), ...(o.maxPerKind ? [{ mode: LIBRE[0], cap: undefined }] : [])]
  for (const { mode, cap } of plans) {
    for (let attempt = 0; attempt < 40; attempt++) {
      let order = weightedOrder(candidates, byFame, rand)
      if (mode.band && order.length > 0) {
        // Fenêtre d'un facteur `band` placée au hasard autour d'un élément tiré (connu de préférence).
        const lo = sc(order[0].value) / mode.band ** rand()
        order = order.filter((m) => sc(m.value) >= lo && sc(m.value) <= lo * mode.band!)
      }
      const chosen: Measured[] = []
      const perKind = new Map<string, number>()
      for (const m of order) {
        if (chosen.length === count) break
        if (cap && m.kind && (perKind.get(m.kind) ?? 0) >= cap) continue
        if (spaced(m.value, chosen, mode.ratio, sc) && !chosen.some((c) => key(c) === key(m))) {
          chosen.push(m)
          if (m.kind) perKind.set(m.kind, (perKind.get(m.kind) ?? 0) + 1)
        }
      }
      if (chosen.length === count) return chosen.sort((a, b) => a.value - b.value)
    }
  }
  throw new NotEnoughError('Plus assez d’éléments inédits pour un classement.')
}

/**
 * « Changer » : remplace `current[index]` par un élément inédit qui reste bien écarté des autres. Si le classement
 * est serré (tout tient dans un facteur 10), le remplaçant reste de préférence dans la même fourchette.
 */
export function replaceInRanking(pool: readonly Measured[], current: readonly Measured[], index: number, rand: Rand, sc: Scale = identity): Measured {
  const others = current.filter((_, i) => i !== index)
  const taken = new Set(current.map(key))
  const options = pool.filter((m) => !taken.has(key(m)) && spaced(m.value, others, MIN_RATIO, sc))
  if (options.length === 0) throw new NotEnoughError('Aucun autre élément ne convient à ce classement.')
  const values = others.map((o) => sc(o.value)).filter((v) => v > 0)
  if (values.length > 1) {
    const min = Math.min(...values)
    const max = Math.max(...values)
    if (max / min <= 10) {
      const near = options.filter((m) => sc(m.value) >= min / 1.5 && sc(m.value) <= max * 1.5)
      if (near.length > 0) return weightedOrder(near, byFame, rand)[0]
    }
  }
  return weightedOrder(options, byFame, rand)[0]
}
