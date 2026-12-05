/**
 * Répartit des joueurs sans équipe : ordre mélangé (Fisher-Yates), puis chacun va dans l'équipe la moins
 * nombreuse (à égalité, la première dans l'ordre des équipes).
 */
export function balanceTeams(
  teams: { id: string; count: number }[],
  playerIds: string[],
  random: () => number = Math.random,
): { playerId: string; teamId: string }[] {
  if (teams.length === 0) return []
  const order = [...playerIds]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  const sizes = teams.map((t) => t.count)
  return order.map((playerId) => {
    let k = 0
    for (let i = 1; i < sizes.length; i++) if (sizes[i] < sizes[k]) k = i
    sizes[k]++
    return { playerId, teamId: teams[k].id }
  })
}
