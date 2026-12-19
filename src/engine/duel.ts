/** Course : `teamId` = équipe qui a trouvé la première (absent si personne n'a trouvé). */
export interface DuelJudgement { ok: boolean; face?: number; teamId?: string; playerId?: string }
/**
 * list : chacun son tour sur une liste ; faces : grille de visages ;
 * race : course, la première équipe à `lives` bonnes réponses gagne (7 calculs, 4 pour gagner : un BO7).
 */
export type DuelKind = 'list' | 'faces' | 'race'
export interface DuelStatus {
  lives: Record<string, number>
  /** Course : bonnes réponses de chaque équipe (0 pour les autres jeux). */
  found: Record<string, number>
  alive: string[]
  turnTeamId: string | null
  /** Index de l'item à soumettre (liste) ; `null` pour les visages et quand les items sont épuisés. */
  nextItem: number | null
  cited: number[]
  winnerTeamId: string | null
  exhausted: boolean
}

/** Vies de départ : les mêmes pour tous, ou par équipe (bonus de la roue). Course : bonnes réponses pour gagner. */
export type DuelLives = number | Record<string, number>
const livesOf = (lives: DuelLives, teamId: string): number => (typeof lives === 'number' ? lives : (lives[teamId] ?? 1))

/**
 * État dérivé d'un duel à partir de son seul historique de jugements.
 * `teamIds` : équipes triées par position ; la première à jouer est `itemIndex mod teamIds.length`.
 */
export function duelStatus(
  teamIds: string[], itemIndex: number, lives: DuelLives, kind: DuelKind, itemCount: number, history: DuelJudgement[],
): DuelStatus {
  const n = teamIds.length
  const left = teamIds.map((id) => livesOf(lives, id))
  const cited: number[] = []
  const aliveCount = () => left.filter((l) => l > 0).length
  const hasWinner = () => n >= 2 && aliveCount() === 1
  if (kind === 'race') return raceStatus(teamIds, typeof lives === 'number' ? lives : Math.max(1, ...Object.values(lives)), itemCount, history)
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
  const listed = kind === 'list'
  const exhausted = listed && played >= itemCount
  return {
    lives: Object.fromEntries(teamIds.map((id, i) => [id, Math.max(0, left[i])])),
    found: Object.fromEntries(teamIds.map((id) => [id, 0])),
    alive: teamIds.filter((_, i) => left[i] > 0),
    turnTeamId: n === 0 || winner || aliveCount() === 0 ? null : teamIds[cur],
    nextItem: listed && !exhausted && !winner ? played : null,
    cited,
    winnerTeamId: winner,
    exhausted,
  }
}

/**
 * Course (calcul mental) : chaque bonne réponse rapporte un point à l'équipe la plus rapide ; personne n'est éliminé.
 * La première à `target` points gagne. Calculs épuisés sans gagnant : l'équipe seule en tête gagne ; à égalité, personne
 * (l'animateur peut ajouter un calcul décisif).
 */
function raceStatus(teamIds: string[], target: number, itemCount: number, history: DuelJudgement[]): DuelStatus {
  const found = new Map(teamIds.map((id) => [id, 0]))
  let winner: string | null = null
  let played = 0
  for (const j of history) {
    if (teamIds.length < 2 || winner) break
    if (j.ok && j.teamId !== undefined && found.has(j.teamId)) {
      const k = found.get(j.teamId)! + 1
      found.set(j.teamId, k)
      if (k >= target) winner = j.teamId
    }
    played += 1
  }
  const exhausted = played >= itemCount
  if (!winner && exhausted && teamIds.length >= 2) {
    const best = Math.max(...found.values())
    const leaders = teamIds.filter((id) => found.get(id) === best)
    if (best > 0 && leaders.length === 1) winner = leaders[0]
  }
  return {
    lives: Object.fromEntries(teamIds.map((id) => [id, target])),
    found: Object.fromEntries(found),
    alive: [...teamIds],
    turnTeamId: null,
    nextItem: !exhausted && !winner ? played : null,
    cited: [],
    winnerTeamId: winner,
    exhausted,
  }
}

/** Duel à tour de rôle : l'équipe qui jouait au moment de chaque jugement de l'historique. */
export function turnLog(
  teamIds: string[], itemIndex: number, lives: DuelLives, kind: DuelKind, itemCount: number, history: DuelJudgement[],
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
