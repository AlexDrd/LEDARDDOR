/** Cœurs d'une équipe : `true` = plein, `false` = perdu ; toujours `max` cœurs (au moins `lives`). */
export function heartsArray(lives: number, max: number): boolean[] {
  const total = Math.max(max, lives, 0)
  const full = Math.max(0, lives)
  return Array.from({ length: total }, (_, i) => i < full)
}

/** Colonnes de la grille de visages : 6 au plus, jamais plus de 5 rangées (30 visages = 6 × 5). */
export function gridColumns(count: number): number {
  if (count <= 0) return 1
  return Math.min(6, Math.max(2, Math.ceil(count / 5)))
}

export interface DuelControlsInput {
  /** Statut de la manche. */
  status: 'open' | 'closed' | undefined
  /** `host.duel.expected`, ou null hors duel. */
  expected: number | null
  /** `expected` du dernier envoi encore non confirmé par l'instantané, sinon null. */
  sent: number | null
  /** Une requête est en cours. */
  busy: boolean
}

export interface DuelControls {
  /** Le panneau de jugement est affiché (manche duel ouverte). */
  visible: boolean
  /** Les boutons ✅ / ❌ sont actifs. */
  canJudge: boolean
  /** « Annuler le dernier jugement » est actif. */
  canUndo: boolean
}

/** Boutons actifs : manche ouverte, aucune requête en cours, et `expected` a changé depuis le dernier envoi. */
export function duelControls({ status, expected, sent, busy }: DuelControlsInput): DuelControls {
  const visible = status === 'open' && expected !== null
  const free = visible && !busy && sent !== expected
  return { visible, canJudge: free, canUndo: free && (expected ?? 0) > 0 }
}

interface DuelLike {
  teams: { teamId: string; lives: number; alive: boolean }[]
  turnTeamId: string | null
}

/**
 * Équipe qui serait éliminée par ce jugement, si cela laisse une seule équipe en vie (fin du duel) ; sinon null.
 * Seul un ❌ de l'équipe au tour, à sa dernière vie, avec exactement deux équipes en vie, est décisif.
 */
export function decisiveElimination(duel: DuelLike | null | undefined, ok: boolean): string | null {
  if (!duel || ok || !duel.turnTeamId) return null
  const alive = duel.teams.filter((t) => t.alive)
  const turn = alive.find((t) => t.teamId === duel.turnTeamId)
  return turn && turn.lives <= 1 && alive.length === 2 ? turn.teamId : null
}
