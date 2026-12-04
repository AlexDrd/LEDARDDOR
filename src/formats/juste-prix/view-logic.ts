import type { TurnVerdict } from '../types'

/** Délai entre deux appels `tick` tant que l'échéance dépassée est encore affichée. */
export const TICK_RETRY_MS = 2000
/** Marge après l'échéance : évite un appel précoce dû à l'estimation de l'horloge serveur. */
const TICK_MARGIN_MS = 150

export interface Guess { teamId: string; value: number; verdict: TurnVerdict }

export function verdictLabel(v: TurnVerdict): string {
  return v === 'plus' ? 'C\u2019est plus !' : v === 'moins' ? 'C\u2019est moins !' : 'Exact !'
}

export function verdictArrow(v: TurnVerdict): string {
  return v === 'plus' ? '↑' : v === 'moins' ? '↓' : '='
}

export const euro = (n: number): string => `${n.toLocaleString('fr-FR', { useGrouping: true })} €` // toujours groupé : « 5 678 € »

/** Les `n` dernières propositions, la plus récente d'abord. */
export function lastGuesses(history: Guess[], n: number): Guess[] {
  return history.slice(-n).reverse()
}

/**
 * Délai (ms) avant le prochain appel `tick`, ou null sans échéance.
 * Avant l'échéance : attendre jusqu'à elle. Après : tout de suite la première fois,
 * puis une relance toutes les TICK_RETRY_MS (`lastAttempt` : heure serveur du dernier appel pour cette échéance).
 */
export function nextTickDelay(deadline: number | null, serverNow: number, lastAttempt: number | null): number | null {
  if (deadline === null) return null
  if (serverNow < deadline) return deadline - serverNow + TICK_MARGIN_MS
  if (lastAttempt === null) return 0
  return Math.max(0, lastAttempt + TICK_RETRY_MS - serverNow)
}

/** Bouton « Passer le tour » : manche tour par tour ouverte. */
export function canSkipTurn(round: { status: 'open' | 'closed'; turn?: { teamId: string | null } } | null | undefined): boolean {
  return !!round && round.status === 'open' && !!round.turn
}
