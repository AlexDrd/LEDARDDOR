import type { GameState, ItemMeta } from './types'

/**
 * La réponse est tombée : question terminée (dévoilée, trouvée ou duel gagné), entracte des scores ou cérémonie.
 * C'est le moment où les joueurs peuvent réagir sans gêner personne.
 */
export function answerShown(s: GameState, meta: ItemMeta | undefined): boolean {
  if (s.phase === 'ended') return !s.closed
  if (s.phase !== 'playing' || !meta) return false
  if (meta.kind === 'scores') return true
  if (meta.kind !== 'question') return false
  if (meta.duel) return s.round?.status === 'closed'
  if (meta.team) return !!s.round?.team?.revealed
  const reveal = meta.turns?.revealStep ?? meta.speed?.revealStep ?? meta.steps - 1
  return s.step >= reveal && s.round?.status !== 'open'
}
