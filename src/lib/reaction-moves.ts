import { REACTION_SLOTS, type ReactionSlot } from './ambiance'

/** Une mise en scène par réaction, dans l'ordre des emplacements (voir `.rx-…` dans globals.css). */
export interface ReactionMove { id: string; text: string }
const MOVES: readonly ReactionMove[] = [
  { id: 'piece', text: 'Monte en tournant sur elle-même, comme une pièce.' },
  { id: 'zoom', text: 'Gros plan dramatique, en trois coups.' },
  { id: 'dedain', text: 'Passe la tête à gauche ou à droite, juge, et repart.' },
  { id: 'cri', text: 'Surgit en grand et tremble de partout.' },
  { id: 'pancarte', text: 'Descend au bout d’une corde et se balance.' },
  { id: 'chute', text: 'Tombe du ciel, s’écrase et dégouline.' },
  { id: 'fou-rire', text: 'Se roule par terre, morte de rire.' },
  { id: 'doute', text: 'S’approche tout près, pas convaincue, puis recule.' },
  { id: 'muscle', text: 'Atterrit lourdement et gonfle les muscles.' },
  { id: 'regard', text: 'Sort d’un bord au hasard, regarde ailleurs et se cache.' },
  { id: 'rebonds', text: 'Traverse l’écran en rebondissant.' },
  { id: 'grappin', text: 'Traverse l’écran au bout d’un grappin.' },
]
/** Réactions d'origine, sans image de l'organisateur. */
const THROWN: ReactionMove = { id: 'tomate', text: 'Lancée, elle s’écrase sur l’écran.' }
const FLOAT: ReactionMove = { id: 'ballon', text: 'Monte en flottant sur l’écran.' }

/** Au-delà de la douzième, on reprend dans l'ordre. */
export function reactionMove(slot: ReactionSlot, picture: boolean): ReactionMove {
  if (!picture) return slot === 'reaction-tomate' ? THROWN : FLOAT
  return MOVES[Math.max(0, REACTION_SLOTS.indexOf(slot)) % MOVES.length]
}
