import { COUNTRIES, type Country } from '@/lib/countries'
import { flagLevel, type FlagLevel } from '@/lib/flag-levels'
import { NotEnoughError, shuffle, type Rand } from './random'

/** Une page de drapeaux : `n` pays absents de la banque (`used` = codes ISO en minuscules), d'un seul niveau si `level`. */
export function pickCountries(used: ReadonlySet<string>, rand: Rand, n = 6, level?: FlagLevel): Country[] {
  const pool = COUNTRIES.filter((c) => !used.has(c.code) && (level === undefined || flagLevel(c.code) === level))
  if (pool.length < n) throw new NotEnoughError(`Plus assez de pays inédits : il en reste ${pool.length}, il en faut ${n}.`)
  return shuffle(pool, rand).slice(0, n)
}
