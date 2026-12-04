import { computeScores } from '@/engine/scores'
import { turnTeamId } from '@/engine/turns'
import type { ItemMeta } from '@/engine/types'
import type { PublicSnapshot } from '@/engine/snapshot'
import { getFormat, resolveSteps } from '@/formats/registry'
import type { GameRow, GameStore, QuizItemRow } from './store'

/** Réponse d'une équipe = sa tentative la plus récente, quel que soit le nombre de tentatives de la manche. */
export async function latestTeamAnswers(store: GameStore, gameId: string, key: string, teamIds: string[]): Promise<Map<string, string>> {
  return new Map((await store.latestAttemptPerTeam(gameId, key, teamIds)).map((a) => [a.teamId, a.text]))
}

export function buildMetas(rows: QuizItemRow[]): ItemMeta[] {
  return rows.map((r) => {
    if (r.kind !== 'question' || !r.question) return { id: r.id, kind: r.kind, steps: 1 }
    const f = getFormat(r.question.format)
    const meta: ItemMeta = { id: r.id, kind: 'question', steps: resolveSteps(f, r.question.content) }
    if (f.speed) meta.speed = { openStep: f.speed.openStep, revealStep: f.speed.revealStep }
    if (f.team) meta.team = { rounds: f.team.rounds(r.question.content), seconds: f.team.seconds(r.question.content) }
    if (f.turns) meta.turns = { openStep: f.turns.openStep, revealStep: f.turns.revealStep, seconds: f.turns.seconds(r.question.content) }
    return meta
  })
}

export function nextLabelOf(rows: QuizItemRow[], index: number): string | null {
  const n = rows[index + 1]
  if (!n) return null
  if (n.label) return n.label
  if (n.kind === 'question' && n.question) return getFormat(n.question.format).label
  return n.kind === 'scores' ? 'Scores' : 'Titre'
}

export async function buildPublic(store: GameStore, game: GameRow, rows: QuizItemRow[]): Promise<PublicSnapshot> {
  const [teams, players, events, wins] = await Promise.all([
    store.listTeams(game.id), store.listPlayers(game.id),
    store.listScoreEvents(game.id), store.listWins(game.id),
  ])
  const scores = computeScores(teams.map((t) => t.id), events)
  const s = game.state
  const row = s.phase === 'playing' ? rows[s.index] : undefined
  let current: PublicSnapshot['current'] = null
  if (row) {
    const meta = buildMetas([row])[0]
    let view = null
    if (row.kind === 'question' && row.question) {
      view = { format: row.question.format, step: s.step, data: getFormat(row.question.format).publicView(row.question.content, s.step) }
    }
    let round: NonNullable<PublicSnapshot['current']>['round'] = null
    if (s.round) {
      const w = wins.find((x) => x.roundKey === s.round!.key)
      round = { status: s.round.status, winner: w ? { teamId: w.teamId } : null }
      const tn = s.round.turn
      if (tn && row.question) {
        const f = getFormat(row.question.format)
        const content = row.question.content
        round.turn = {
          teamId: s.round.status === 'open' && teams.length > 0 ? turnTeamId(teams.map((t) => t.id), s.index, tn.n) : null,
          deadline: tn.deadline,
          history: (s.guesses?.[s.round.key] ?? []).map((g) => ({
            teamId: g.teamId, value: g.value, verdict: f.turns ? f.turns.judge(content, g.value) : 'plus',
          })),
        }
      }
      const rt = s.round.team
      if (rt) {
        const answers = await latestTeamAnswers(store, game.id, s.round.key, teams.map((t) => t.id))
        const q = row.question
        const f = q ? getFormat(q.format) : undefined
        round.team = {
          deadline: rt.deadline,
          answered: teams.filter((t) => answers.has(t.id)).map((t) => t.id),
          results: rt.revealed && q && f?.team
            ? teams.map((t) => {
                const answer = answers.get(t.id) ?? null
                return { teamId: t.id, answer, correct: answer !== null && f.team!.score(q.content, rt.index, answer) > 0 }
              })
            : null,
        }
      }
    }
    current = { itemId: row.id, kind: row.kind, label: row.label, step: s.step, steps: meta.steps, view, round }
  }
  return {
    code: game.code, version: game.version, serverNow: Date.now(), phase: s.phase, overlay: s.overlay,
    teams: teams.map((t) => {
      const ps = players.filter((p) => p.teamId === t.id)
      return { id: t.id, name: t.name, color: t.color, score: scores[t.id] ?? 0, players: ps.length, nicknames: ps.map((p) => p.nickname) }
    }),
    current,
  }
}
