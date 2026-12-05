export interface DuelJudgement { ok: boolean; face?: number }
export interface DuelStatus {
  lives: Record<string, number>
  alive: string[]
  turnTeamId: string | null
  /** Index de l'item à soumettre (liste) ; `null` pour les visages et quand les items sont épuisés. */
  nextItem: number | null
  cited: number[]
  winnerTeamId: string | null
  exhausted: boolean
}

/**
 * État dérivé d'un duel à partir de son seul historique de jugements.
 * `teamIds` : équipes triées par position ; la première à jouer est `itemIndex mod teamIds.length`.
 */
export function duelStatus(
  teamIds: string[], itemIndex: number, lives: number, kind: 'list' | 'faces', itemCount: number, history: DuelJudgement[],
): DuelStatus {
  const n = teamIds.length
  const left = teamIds.map(() => lives)
  const cited: number[] = []
  const aliveCount = () => left.filter((l) => l > 0).length
  const hasWinner = () => n >= 2 && aliveCount() === 1
  let cur = n === 0 ? 0 : (((itemIndex % n) + n) % n)
  let played = 0
  for (const j of history) {
    if (n === 0 || hasWinner()) break
    if (!j.ok) left[cur] -= 1
    else if (kind === 'faces' && j.face !== undefined) cited.push(j.face)
    played += 1
    for (let step = 1; step <= n; step++) {
      const cand = (cur + step) % n
      if (left[cand] > 0) { cur = cand; break }
    }
  }
  const winner = hasWinner() ? teamIds[left.findIndex((l) => l > 0)] : null
  const exhausted = kind === 'list' && played >= itemCount
  return {
    lives: Object.fromEntries(teamIds.map((id, i) => [id, Math.max(0, left[i])])),
    alive: teamIds.filter((_, i) => left[i] > 0),
    turnTeamId: n === 0 || winner || aliveCount() === 0 ? null : teamIds[cur],
    nextItem: kind === 'list' && !exhausted && !winner ? played : null,
    cited,
    winnerTeamId: winner,
    exhausted,
  }
}

/** Le jugement est-il recevable dans l'état donné ? */
export function canJudge(status: DuelStatus, kind: 'list' | 'faces', j: DuelJudgement, itemCount: number): boolean {
  if (status.winnerTeamId !== null) return false
  if (kind === 'list') return !status.exhausted && j.face === undefined
  if (!j.ok) return j.face === undefined
  const f = j.face
  if (f === undefined || !Number.isInteger(f) || f < 0 || f >= itemCount) return false
  return !status.cited.includes(f)
}
