import { normalizeAnswer } from '@/lib/matching'
import type { QuestionRow } from '@/server/atelier'

export interface BankExclusions { countries: Set<string>; faces: Set<string>; words: Set<string>; measured: Set<string>; prices: Set<string>; pongistes: Set<string>; swaps: Set<string> }

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Ce qui est déjà dans la banque (noms normalisés, codes pays en minuscules) : jamais retiré au sort. */
export function bankExclusions(questions: readonly QuestionRow[]): BankExclusions {
  const ex: BankExclusions = { countries: new Set(), faces: new Set(), words: new Set(), measured: new Set(), prices: new Set(), pongistes: new Set(), swaps: new Set() }
  const add = (set: Set<string>, v: unknown) => { if (typeof v === 'string' && v.trim()) set.add(normalizeAnswer(v)) }
  for (const q of questions) {
    const c = q.content as any
    if (!c || typeof c !== 'object') continue
    if (q.format === 'drapeaux' && typeof c.countryCode === 'string' && c.countryCode) ex.countries.add(c.countryCode.toLowerCase())
    if (q.format === 'duel' && c.variant === 'visages' && Array.isArray(c.faces)) for (const f of c.faces) add(ex.faces, f?.name)
    if (q.format === 'duel' && c.variant === 'orthographe' && Array.isArray(c.words)) for (const w of c.words) add(ex.words, w)
    if (q.format === 'classement' && Array.isArray(c.items)) for (const i of c.items) add(ex.measured, i?.name)
    if (q.format === 'raciste') add(ex.pongistes, c.name)
    if (q.format === 'swap-face') for (const p of [c.personA, c.personB]) add(ex.swaps, `${p?.first ?? ''} ${p?.last ?? ''}`)
    if (q.format === 'juste-prix' && Array.isArray(c.items)) for (const i of c.items) add(ex.prices, i?.name)
    if (q.format === 'comparaison' && Array.isArray(c.pairs)) for (const p of c.pairs) { add(ex.measured, p?.a?.name); add(ex.measured, p?.b?.name) }
  }
  return ex
}
