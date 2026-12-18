interface RoundLike {
  status: 'open' | 'closed'
  winner: { teamId: string } | null
  turn?: { teamId: string | null; history: { teamId: string; verdict: string }[] }
  duel?: { winnerTeamId: string | null; phones?: boolean }
  team?: unknown
}

export type PlayerMode = 'team' | 'speed' | 'winner' | 'watch'

/** Ce que le téléphone affiche : saisie d'équipe, saisie de rapidité, équipe gagnante ou « Regardez l'écran ». */
export function playerMode(round: RoundLike | null | undefined, hasTeamAnswer: boolean): PlayerMode {
  if (!round) return 'watch'
  if (round.status === 'open') {
    if (hasTeamAnswer) return 'team'
    // Manches d'équipe, tour par tour et duel : jamais le champ de rapidité, sauf calcul mental ouvert aux téléphones.
    return !round.team && !round.turn && (!round.duel || round.duel.phones) ? 'speed' : 'watch'
  }
  return 'winner'
}

/** Gagnant d'une manche fermée : duel, serveur, ou auteur d'une dernière proposition exacte. */
export function roundWinnerId(round: RoundLike | null | undefined): string | undefined {
  if (!round) return undefined
  if (round.duel) return round.duel.winnerTeamId ?? undefined
  if (round.winner) return round.winner.teamId
  const last = round.turn?.history[round.turn.history.length - 1]
  return last?.verdict === 'exact' ? last.teamId : undefined
}
