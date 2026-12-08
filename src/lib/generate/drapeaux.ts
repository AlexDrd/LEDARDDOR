import { COUNTRIES, type Country } from '@/lib/countries'
import { NotEnoughError, shuffle, type Rand } from './random'

/** Une page de drapeaux : `n` pays absents de la banque (`used` = codes ISO en minuscules). */
export function pickCountries(used: ReadonlySet<string>, rand: Rand, n = 6): Country[] {
  const pool = COUNTRIES.filter((c) => !used.has(c.code))
  if (pool.length < n) throw new NotEnoughError(`Plus assez de pays inédits : il en reste ${pool.length}, il en faut ${n}.`)
  return shuffle(pool, rand).slice(0, n)
}
