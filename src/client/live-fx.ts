import type { PublicSnapshot } from '@/engine/snapshot'
import { REACTION_BURST, REACTION_SLOTS, ambianceOn, type ReactionSlot } from '@/lib/ambiance'
import { roundWinnerId } from './player-mode'

type Current = NonNullable<PublicSnapshot['current']>

/** Équipe qui a trouvé : gagnante de la manche, ou seule à avoir juste à un vote d'équipe. */
export function foundBy(round: Current['round']): string | null {
  if (round?.team) {
    const right = (round.team.results ?? []).filter((r) => r.correct)
    return right.length === 1 ? right[0].teamId : null
  }
  return roundWinnerId(round) ?? null
}

/** Ce que la télé retient d'un instantané à l'autre pour voir une victoire se produire. */
export interface Seen { key: string | null; open: boolean; winner: string | null }
export function seenOf(s: PublicSnapshot): Seen {
  const cur = s.phase === 'playing' ? s.current : null
  return { key: cur?.itemId ?? null, open: cur?.round?.status === 'open', winner: cur ? foundBy(cur.round) : null }
}

/** Victoire vécue en direct : jamais en revenant sur une question déjà jouée, ni sur une télé rechargée. */
export const justFound = (before: Seen, now: Seen): boolean =>
  before.key !== null && before.key === now.key && before.open && before.winner === null && now.winner !== null

/**
 * Début de l'attente (heure serveur) quand on guette une première réponse au téléphone, sinon null.
 * Seulement les questions de rapidité : ailleurs un chrono ou un tour de parole occupe déjà la salle.
 */
export function waitingSince(s: PublicSnapshot): number | null {
  if (s.phase !== 'playing' || s.overlay || s.wheel || !ambianceOn(s.ambiance, 'ascenseur')) return null
  const round = s.current?.round
  if (!round || round.status !== 'open' || round.winner || round.team || round.turn || round.duel) return null
  return s.current?.stepStartedAt ?? null
}

/** Même réaction choisie par plusieurs personnes en peu de temps : elle s'affiche en gros. */
export const CROWD_WINDOW_MS = 4000
export interface Vote { who: string; slot: ReactionSlot; at: number }
/** Combien de personnes différentes viennent de choisir cette réaction (le spam d'une seule compte pour une). */
export const crowdOn = (votes: readonly Vote[], slot: ReactionSlot, now: number): number =>
  new Set(votes.filter((v) => v.slot === slot && now - v.at < CROWD_WINDOW_MS).map((v) => v.who)).size
/** Trois personnes ; toutes les deux s'il n'y a que deux joueurs. */
export const crowdNeeded = (players: number): number => Math.min(3, Math.max(2, players))

/** Message public, donc non fiable : seulement des réactions connues, en quantité raisonnable. */
export function parseReaction(payload: unknown): { who: string; taps: { slot: ReactionSlot; n: number }[] } | null {
  const p = (payload ?? {}) as { who?: unknown; taps?: unknown }
  if (typeof p.who !== 'string' || !Array.isArray(p.taps)) return null
  const taps = p.taps.slice(0, REACTION_SLOTS.length).flatMap((t: { reaction?: unknown; n?: unknown } | null) => {
    const slot = REACTION_SLOTS.find((s) => s === t?.reaction)
    const n = Math.min(REACTION_BURST, Math.max(1, Math.floor(Number(t?.n) || 1)))
    return slot ? [{ slot, n }] : []
  })
  return taps.length > 0 ? { who: p.who.slice(0, 20), taps } : null
}
