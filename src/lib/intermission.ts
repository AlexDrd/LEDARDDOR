import type { TeamView } from '@/engine/snapshot'

export type IntermissionRow = {
  team: TeamView
  /** Rang avec ex æquo (1 = en tête). */
  rank: number
  /** Ordre d'apparition à l'écran : 0 pour la dernière équipe, le premier arrive en dernier (suspense). */
  reveal: number
  /** Points de retard sur la tête (0 pour les premiers). */
  behind: number
  leader: boolean
}

/** Classement de l'entracte : trié du premier au dernier, révélé du dernier au premier. */
export function intermissionRows(teams: TeamView[]): IntermissionRow[] {
  const ranked = [...teams].sort((a, b) => b.score - a.score)
  const top = ranked[0]?.score ?? 0
  return ranked.map((team, i) => {
    const rank = 1 + ranked.filter((t) => t.score > team.score).length
    return { team, rank, reveal: ranked.length - 1 - i, behind: top - team.score, leader: rank === 1 && team.score > 0 }
  })
}

/** Petite phrase sous le nom : écart avec la tête, ou l'égalité en tête. */
export function standingLine(row: IntermissionRow, rows: IntermissionRow[]): string {
  if (row.rank === 1) {
    const tied = rows.filter((r) => r.rank === 1).length
    if (row.team.score <= 0) return 'Tout reste à jouer'
    return tied > 1 ? 'À égalité en tête' : 'En tête de la soirée'
  }
  return `à ${row.behind} point${row.behind > 1 ? 's' : ''} de la tête`
}
