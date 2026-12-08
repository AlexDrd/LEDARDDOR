/** Course : `teamId` = équipe qui a trouvé la première (absent si personne n'a trouvé). */
export interface DuelJudgement { ok: boolean; face?: number; teamId?: string }
/** list : chacun son tour sur une liste ; faces : grille de visages ; race : course, la plus rapide retire une vie aux autres. */
export type DuelKind = 'list' | 'faces' | 'race'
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
  teamIds: string[], itemIndex: number, lives: number, kind: DuelKind, itemCount: number, history: DuelJudgement[],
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
    if (kind === 'race') {
      // La plus rapide retire une vie à chacune des autres équipes encore en vie ; personne : rien.
      const finder = j.ok && j.teamId !== undefined ? teamIds.indexOf(j.teamId) : -1
      if (finder >= 0) left.forEach((l, i) => { if (i !== finder && l > 0) left[i] -= 1 })
      played += 1
      continue
    }
    if (!j.ok) left[cur] -= 1
    else if (kind === 'faces' && j.face !== undefined) cited.push(j.face)
    played += 1
    for (let step = 1; step <= n; step++) {
      const cand = (cur + step) % n
      if (left[cand] > 0) { cur = cand; break }
    }
  }
  const winner = hasWinner() ? teamIds[left.findIndex((l) => l > 0)] : null
  const listed = kind === 'list' || kind === 'race'
  const exhausted = listed && played >= itemCount
  return {
    lives: Object.fromEntries(teamIds.map((id, i) => [id, Math.max(0, left[i])])),
    alive: teamIds.filter((_, i) => left[i] > 0),
    turnTeamId: n === 0 || winner || aliveCount() === 0 || kind === 'race' ? null : teamIds[cur],
    nextItem: listed && !exhausted && !winner ? played : null,
    cited,
    winnerTeamId: winner,
    exhausted,
  }
}

/** Duel à tour de rôle : l'équipe qui jouait au moment de chaque jugement de l'historique. */
export function turnLog(
  teamIds: string[], itemIndex: number, lives: number, kind: DuelKind, itemCount: number, history: DuelJudgement[],
): { teamId: string | null; ok: boolean }[] {
  return history.map((j, k) => ({ teamId: duelStatus(teamIds, itemIndex, lives, kind, itemCount, history.slice(0, k)).turnTeamId, ok: j.ok }))
}

/** Le jugement est-il recevable dans l'état donné ? */
export function canJudge(status: DuelStatus, kind: DuelKind, j: DuelJudgement, itemCount: number): boolean {
  if (status.winnerTeamId !== null) return false
  if (kind === 'race') {
    if (status.exhausted || j.face !== undefined) return false
    return j.ok ? j.teamId !== undefined && status.alive.includes(j.teamId) : j.teamId === undefined
  }
  if (j.teamId !== undefined) return false
  if (kind === 'list') return !status.exhausted && j.face === undefined
  if (!j.ok) return j.face === undefined
  const f = j.face
  if (f === undefined || !Number.isInteger(f) || f < 0 || f >= itemCount) return false
  return !status.cited.includes(f)
}
