import { NotEnoughError, type Rand } from './random'

/** Catégories du calcul mental, de la plus simple à la plus dure (le tirage les enchaîne dans cet ordre). */
export const CALC_LEVELS = [
  { id: 'additions', label: 'Additions à retenue sous 100 (39 + 57)' },
  { id: 'soustractions', label: 'Soustractions à retenue sous 100 (83 − 47)' },
  { id: 'tables', label: 'Tables de multiplication pas faciles (7 × 8, 12 × 9)' },
  { id: 'multiplications', label: 'Deux chiffres fois un chiffre (47 × 6)' },
  { id: 'grands', label: 'Additions et soustractions à 3 chiffres (487 + 356)' },
  { id: 'mixtes', label: 'Multiplication puis addition ou soustraction (23 × 7 + 48)' },
  { id: 'experts', label: 'Experts : 2 chiffres × 2 chiffres, doubles produits (34 × 27)' },
] as const
export type CalcLevel = (typeof CALC_LEVELS)[number]['id']
export const CALC_LEVEL_IDS = CALC_LEVELS.map((l) => l.id) as [CalcLevel, ...CalcLevel[]]

/** Fait de tête : jamais plus de 5 000, jamais négatif. */
export const CALC_MAX = 5000

export interface Calc { q: string; a: string }

const PLUS = '+'
const MINUS = '−'
const TIMES = '×'

/**
 * Nombres ronds : jamais dans les catégories simples (ils rendraient le calcul trop facile) ;
 * dans les plus complexes (grands, mixtes, experts), on en garde un sur deux tirés, pour en voir un ou deux par partie (20 × 13 + 37).
 */
export const ROUND_KEEP = 0.5

/** Entier dans [lo, hi] ; un multiple de 10 n'est gardé que si `round` (et seulement une fois sur deux). */
function n(rand: Rand, lo: number, hi: number, round = false): number {
  for (;;) {
    const x = lo + Math.floor(rand() * (hi - lo + 1))
    if (x % 10 !== 0 || (round && rand() < ROUND_KEEP)) return x
  }
}
const pick = <T>(rand: Rand, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]
/** Résultat lisible par l'animateur : « 3 871 ». */
export const formatAnswer = (x: number) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')

/** Un calcul de la catégorie ; `null` si le tirage ne respecte pas les règles (on retire). */
function attempt(level: CalcLevel, rand: Rand): [string, number] | null {
  switch (level) {
    case 'additions': {
      const a = n(rand, 11, 88), b = n(rand, 11, 88)
      return (a % 10) + (b % 10) >= 10 && a + b <= 99 ? [`${a} ${PLUS} ${b}`, a + b] : null
    }
    case 'soustractions': {
      const a = n(rand, 31, 98), b = n(rand, 12, a - 8)
      return a % 10 < b % 10 ? [`${a} ${MINUS} ${b}`, a - b] : null
    }
    case 'tables': {
      const hard = [6, 7, 8, 9, 12] as const
      const a = pick(rand, hard), b = pick(rand, [...hard, 11])
      return a === b && a !== 7 && a !== 8 ? null : [`${a} ${TIMES} ${b}`, a * b]
    }
    case 'multiplications': {
      const a = n(rand, 13, 99), b = n(rand, 3, 9)
      return a % 10 === 1 || a % 10 === 5 ? null : [`${a} ${TIMES} ${b}`, a * b]
    }
    case 'grands': {
      if (rand() < 0.5) {
        const a = n(rand, 120, 899, true), b = n(rand, 110, 899, true)
        const carry = (a % 10) + (b % 10) >= 10 || (a % 100) + (b % 100) >= 100
        return carry && a + b <= 1800 ? [`${a} ${PLUS} ${b}`, a + b] : null
      }
      const a = n(rand, 300, 999, true), b = n(rand, 110, a - 50, true)
      return a % 10 < b % 10 ? [`${a} ${MINUS} ${b}`, a - b] : null
    }
    case 'mixtes': {
      const a = n(rand, 12, 39, true), b = n(rand, 3, 9, true), c = n(rand, 11, 99, true)
      if (rand() < 0.5) return [`${a} ${TIMES} ${b} ${PLUS} ${c}`, a * b + c]
      return a * b - c > 0 ? [`${a} ${TIMES} ${b} ${MINUS} ${c}`, a * b - c] : null
    }
    case 'experts': {
      if (rand() < 0.6) {
        const a = n(rand, 13, 79, true), b = n(rand, 13, 49, true)
        return a !== b && a % 10 !== 1 && b % 10 !== 1 ? [`${a} ${TIMES} ${b}`, a * b] : null
      }
      const a = n(rand, 12, 25, true), b = n(rand, 3, 9, true), c = n(rand, 6, 19, true), d = n(rand, 3, 9, true)
      return [`${a} ${TIMES} ${b} ${PLUS} ${c} ${TIMES} ${d}`, a * b + c * d]
    }
  }
}

/** Un calcul inédit (absent de `exclude`, comparé sur l'énoncé) de la catégorie demandée. */
export function calcAt(level: CalcLevel, exclude: ReadonlySet<string>, rand: Rand): Calc {
  for (let i = 0; i < 500; i++) {
    const r = attempt(level, rand)
    if (!r) continue
    const [q, value] = r
    if (value < 0 || value > CALC_MAX || exclude.has(q)) continue
    return { q, a: formatAnswer(value) }
  }
  throw new NotEnoughError('Plus de calculs inédits dans cette catégorie.')
}

/**
 * Duel calcul mental : `count` calculs (20 par défaut) répartis sur les catégories choisies (toutes par défaut),
 * dans l'ordre de difficulté ; les catégories les plus dures reçoivent le reste de la division.
 */
export function pickCalcs(o: { levels?: readonly CalcLevel[]; count?: number }, rand: Rand): Calc[] {
  const count = o.count ?? 20
  const levels = CALC_LEVEL_IDS.filter((l) => !o.levels?.length || o.levels.includes(l))
  const base = Math.floor(count / levels.length)
  const extra = count % levels.length
  const seen = new Set<string>()
  const out: Calc[] = []
  levels.forEach((level, i) => {
    const k = base + (i >= levels.length - extra ? 1 : 0)
    for (let j = 0; j < k; j++) {
      const c = calcAt(level, seen, rand)
      seen.add(c.q)
      out.push(c)
    }
  })
  return out
}

/** Catégorie d'un énoncé (généré ou tapé à la main), d'après sa forme ; `null` si elle n'est pas reconnue. */
export function calcLevelOf(q: string): CalcLevel | null {
  const tokens = q.replace(/[x*]/gi, TIMES).replace(/-/g, MINUS).match(/\d+|[+−×]/g) ?? []
  const nums = tokens.filter((t) => /\d/.test(t)).map(Number)
  const ops = tokens.filter((t) => !/\d/.test(t))
  if (nums.length === 4 && ops.length === 3) return 'experts'
  if (nums.length === 3 && ops.length === 2) return 'mixtes'
  if (nums.length !== 2 || ops.length !== 1) return null
  const [a, b] = nums
  if (ops[0] === TIMES) return a <= 12 && b <= 12 ? 'tables' : Math.min(a, b) <= 9 ? 'multiplications' : 'experts'
  if (Math.max(a, b) >= 100) return 'grands'
  return ops[0] === PLUS ? 'additions' : 'soustractions'
}
