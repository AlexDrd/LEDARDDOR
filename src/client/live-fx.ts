import type { PublicSnapshot } from '@/engine/snapshot'
import { ambianceOn } from '@/lib/ambiance'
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
