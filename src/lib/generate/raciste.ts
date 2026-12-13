import type { RefPongiste } from '@/data/reference/types'
import type { RacisteContent } from '@/formats/raciste/definition'
import { normalizeAnswer } from '@/lib/matching'
import { teamCountry } from '@/lib/pongistes'
import { NotEnoughError, weightedOrder, type Rand } from './random'

/** Taille d'un tableau du jeu du raciste. */
export const HEADS_PER_BOARD = 3

/** Les joueurs du top 200 actuel sortent plus souvent que les anciens pros (on les a vus à la télé récemment). */
const weight = (p: RefPongiste) => (p.rank ? 3 : 1) * Math.max(1, Math.log2(p.fame + 1))

/**
 * Part des leurres (un Chinois qui joue pour la Chine…) parmi les têtes tirées : assez pour que « pas la Chine »
 * ne soit plus la bonne réponse à coup sûr, assez peu pour que le gag reste les pièges.
 */
export const DECOY_SHARE = 1 / 3

/**
 * Un tableau de `n` têtes absentes de la banque (`exclude` : noms normalisés), de pays différents tant que possible
 * (trois Allemands d'affilée, le gag s'essouffle). Chaque place est un leurre avec la probabilité `DECOY_SHARE`
 * (un piège sinon) ; si l'une des deux familles est épuisée, l'autre complète.
 */
export function pickPongistes(pool: readonly RefPongiste[], exclude: ReadonlySet<string>, rand: Rand, n = HEADS_PER_BOARD): RefPongiste[] {
  const fresh = pool.filter((p) => !exclude.has(normalizeAnswer(p.name)))
  if (fresh.length < n) throw new NotEnoughError(`Plus assez de pongistes inédits : il en reste ${fresh.length}, il en faut ${n}.`)
  const traps = weightedOrder(fresh.filter((p) => !p.decoy), weight, rand)
  const decoys = weightedOrder(fresh.filter((p) => p.decoy), weight, rand)
  const out: RefPongiste[] = []
  const take = (list: RefPongiste[]) =>
    list.find((p) => !out.includes(p) && !out.some((o) => o.countryCode === p.countryCode)) ?? list.find((p) => !out.includes(p))
  while (out.length < n) {
    const [first, second] = rand() < DECOY_SHARE ? [decoys, traps] : [traps, decoys]
    out.push((take(first) ?? take(second))!)
  }
  return out
}

/** « Née à Shanghai (Chine) · n° 16 mondiale » : uniquement des faits de la base. */
export function pongisteAnecdote(p: RefPongiste): string {
  // « en Chine », « au Brésil », « aux États-Unis » : on évite la préposition en citant la ville, ou en toutes lettres.
  const born = p.birthPlace && normalizeAnswer(p.birthPlace) !== normalizeAnswer(p.bornIn)
    ? `${p.sex === 'F' ? 'Née' : 'Né'} à ${p.birthPlace} (${p.bornIn})`
    : `Pays de naissance : ${p.bornIn}`
  const rank = p.rank ? ` · n° ${p.rank} mondial${p.sex === 'F' ? 'e' : ''}` : ''
  return `${born}${rank}`
}

/** Contenu d'une question pour ce joueur (photo déjà copiée dans le stockage). */
export function racisteContent(p: RefPongiste, photo: string): RacisteContent {
  const country = teamCountry(p.countryCode)
  return {
    name: p.name, photo, country: country?.name ?? p.countryCode, aliases: country?.aliases ?? [], anecdote: pongisteAnecdote(p),
  }
}
