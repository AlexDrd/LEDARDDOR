export function computeScores(
  teamIds: string[],
  events: { teamId: string; points: number }[],
): Record<string, number> {
  const scores: Record<string, number> = {}
  for (const id of teamIds) scores[id] = 0
  for (const e of events) {
    if (e.teamId in scores) scores[e.teamId] += e.points
  }
  return scores
}
