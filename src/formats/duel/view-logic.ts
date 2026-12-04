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
