import type { GameState } from './types'
import type { TurnVerdict } from '@/formats/types'

/** Équipe qui a la main : rotation sur les équipes (triées par position), décalée par l'index de l'élément. */
export function turnTeamId(teamIds: string[], itemIndex: number, n: number): string {
  return teamIds[(((itemIndex + n) % teamIds.length) + teamIds.length) % teamIds.length]
}

/** Enregistre une proposition ; exacte : ferme la manche, sinon passe au tour suivant. */
/** Prix exact : la manche se ferme et passe aussitôt à `revealStep` (l'écran du juste prix), sans clic en double. */
export function applyGuess(
  s: GameState, key: string, teamId: string, value: number, verdict: TurnVerdict, now: number, seconds: number, revealStep?: number,
): GameState {
  if (!s.round || s.round.key !== key || s.round.status !== 'open' || !s.round.turn) return s
  const guesses = { ...(s.guesses ?? {}), [key]: [...(s.guesses?.[key] ?? []), { teamId, value }] }
  const turn = verdict === 'exact'
    ? { n: s.round.turn.n, deadline: null }
    : { n: s.round.turn.n + 1, deadline: now + seconds * 1000 }
  const scored = verdict === 'exact' && !(s.scored ?? []).includes(key) ? [...(s.scored ?? []), key] : s.scored
  const reveal = verdict === 'exact' && revealStep !== undefined && s.step < revealStep ? { step: revealStep, stepStartedAt: now } : {}
  return { ...s, ...reveal, guesses, ...(scored ? { scored } : {}), round: { ...s.round, status: verdict === 'exact' ? 'closed' : 'open', turn } }
}

/** Passe au tour suivant si l'échéance est dépassée ; sinon renvoie `s` (même référence). */
export function expireTurn(s: GameState, now: number, seconds: number): GameState {
  const r = s.round
  if (s.phase !== 'playing' || !r || r.status !== 'open' || !r.turn || r.turn.deadline === null) return s
  if (now <= r.turn.deadline) return s
  return { ...s, round: { ...r, turn: { n: r.turn.n + 1, deadline: now + seconds * 1000 } } }
}
