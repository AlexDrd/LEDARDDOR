import { gameTitle } from '@/formats/intros'
import { getFormat } from '@/formats/registry'
import type { GameState } from '@/engine/types'
import type { HeldView } from '@/engine/snapshot'
import type { WheelKeep } from '@/lib/wheel'
import type { QuizItemRow } from './store'

/**
 * Bonus gardés : cases de la roue dont l'effet attend le prochain jeu (points doublés) ou le prochain duel à vies.
 * Les éléments visés sont fixés quand la case sort ; tout le reste (en attente, en cours, passé) en découle.
 */
const isAnnouncement = (r: QuizItemRow) => r.kind === 'intro' && !r.intro?.board
/** Duel où chaque équipe a des vies (pas le calcul mental, qui est une course). */
function hasLives(r: QuizItemRow): boolean {
  const cfg = r.question ? getFormat(r.question.format).duel : undefined
  return !!cfg && cfg.kind(r.question!.content) !== 'race'
}

/** Éléments sur lesquels agit une case sortie à l'écran `index` (vide : plus de jeu ou de duel à venir). */
export function heldItems(rows: QuizItemRow[], index: number, keep: WheelKeep): string[] {
  if (keep !== 'double') {
    const duel = rows.find((r, i) => i > index && hasLives(r))
    return duel ? [duel.id] : []
  }
  // Sur l'annonce d'un jeu, c'est ce jeu-là ; sinon, le suivant.
  const start = rows.findIndex((r, i) => i >= index && isAnnouncement(r))
  if (start < 0) return []
  const end = rows.findIndex((r, i) => i > start && isAnnouncement(r))
  return rows.slice(start, end < 0 ? undefined : end).filter((r) => r.kind === 'question').map((r) => r.id)
}

/** Points d'une manche (`key` : identifiant de l'élément, suivi de `#n` s'il a plusieurs manches) pour l'équipe qui les gagne. */
export function heldPoints(st: GameState, key: string, teamId: string, points: number): number {
  const item = key.split('#')[0]
  const doubles = (st.held ?? []).filter((h) => h.keep === 'double' && h.teamId === teamId && h.items.includes(item)).length
  return points * 2 ** doubles
}

/**
 * Vies de départ d'un duel : le même nombre pour tous, ou un nombre par équipe si un bonus y change quelque chose.
 * Une vie de plus s'ajoute partout, même dans un duel à une seule vie ; une vie en moins ne descend jamais sous 1
 * (les autres n'y gagnent rien : un duel à une vie reste « le premier qui se trompe a perdu »).
 */
export function heldLives(st: GameState, item: string, teamIds: string[], base: number): number | Record<string, number> {
  const held = (st.held ?? []).filter((h) => h.keep !== 'double' && h.items.includes(item))
  if (held.length === 0) return base
  const lives = teamIds.map((id) => Math.max(1, base + held.filter((h) => h.teamId === id).reduce((n, h) => n + (h.keep === 'vie' ? 1 : -1), 0)))
  if (lives.every((n) => n === base)) return base
  return Object.fromEntries(teamIds.map((id, i) => [id, lives[i]]))
}

/** Bonus à montrer : en attente de leur jeu, ou en cours ; ceux dont le jeu est passé ont disparu. */
export function heldViews(st: GameState, rows: QuizItemRow[]): HeldView[] {
  return (st.held ?? []).flatMap(({ items, ...h }): HeldView[] => {
    const at = rows.flatMap((r, i) => (items.includes(r.id) ? [i] : []))
    if (at.length === 0) return [{ ...h, now: false, game: null }]
    if (st.phase === 'ended' || st.index > at[at.length - 1]) return []
    const { format, content } = rows[at[0]].question!
    const variant = (content as { variant?: unknown } | null)?.variant
    return [{ ...h, now: st.index >= at[0], game: gameTitle(format, typeof variant === 'string' ? variant : undefined) }]
  })
}
