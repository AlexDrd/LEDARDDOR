/** Cœurs d'une équipe : `true` = plein, `false` = perdu ; toujours `max` cœurs (au moins `lives`). */
export function heartsArray(lives: number, max: number): boolean[] {
  const total = Math.max(max, lives, 0)
  const full = Math.max(0, lives)
  return Array.from({ length: total }, (_, i) => i < full)
}

/** Place laissée à la grille sur une télé 16:9, sous les équipes et la ligne du dernier jugement (largeur / hauteur). */
const GRID_ASPECT = 2.1

/** Colonnes de la grille de visages : celles qui donnent les plus grandes cases (30 visages = 8 × 4). */
export function gridColumns(count: number): number {
  if (count <= 0) return 1
  let best = 1
  let bestSize = 0
  for (let cols = 1; cols <= count; cols++) {
    const size = Math.min(GRID_ASPECT / cols, 1 / Math.ceil(count / cols))
    if (size > bestSize + 1e-9) {
      best = cols
      bestSize = size
    }
  }
  return best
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
