import type { GameState, ItemMeta } from './types'

/** Entre la fin du chrono et la réponse : les derniers votes, partis à temps, finissent d'arriver. */
const REVEAL_GRACE_MS = 600
/** Vote d'équipe : moment où la réponse s'affiche toute seule (jamais derrière les scores ou la roue). */
export function revealAt(s: GameState): number | null {
  const deadline = s.round?.status === 'open' ? s.round.team?.deadline : null
  return s.phase === 'playing' && deadline && !s.overlay && !s.wheel ? deadline + REVEAL_GRACE_MS : null
}

/** La première question est passée à l'écran : les joueurs pourront invoquer la roue à la prochaine annonce de jeu. Avant, c'est l'animateur qui la présente. */
export const wheelReady = (s: GameState, items: readonly { kind: string }[]): boolean =>
  s.phase === 'playing' && items.slice(0, s.index + 1).some((i) => i.kind === 'question')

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
