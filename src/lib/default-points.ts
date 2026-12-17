import type { FormatId } from '@/formats/types'
import { flagPointsOf } from './flag-levels'

/** Points du Duel Visages (20 visages à retrouver : plus long et plus dur qu'une question simple). */
export const VISAGES_POINTS = 3

/**
 * Points proposés à la création d'une question (pioche, réserve, éditeur) ; l'animateur peut toujours les changer.
 * Drapeaux : 1, ou 2 pour les très difficiles. Duel Visages : 3. Le reste : 1.
 */
export function defaultPoints(format: FormatId, content: unknown): number {
  if (format === 'drapeaux') return flagPointsOf(content)
  if (format === 'duel' && (content as { variant?: unknown } | null)?.variant === 'visages') return VISAGES_POINTS
  return 1
}
