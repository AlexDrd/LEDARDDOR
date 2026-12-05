import { computeScores } from '@/engine/scores'
import { duelStatus, type DuelStatus } from '@/engine/duel'
import { turnTeamId } from '@/engine/turns'
import type { GameState, ItemMeta } from '@/engine/types'
import type { PublicSnapshot } from '@/engine/snapshot'
import { getFormat, resolveSteps } from '@/formats/registry'
import type { DuelConfig } from '@/formats/types'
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
    if (f.duel) meta.duel = { playStep: f.duel.playStep(r.question.content), resultStep: f.duel.resultStep(r.question.content) }
    return meta
  })
}

export interface DuelContext {
  cfg: DuelConfig<unknown>
  content: unknown
  key: string
  history: { ok: boolean; face?: number }[]
  status: DuelStatus
}

/** Contexte du duel d'un élément (`null` si ce n'est pas un duel) ; l'état dérive de l'historique seul. */
export function duelContext(row: QuizItemRow | undefined, st: GameState, teamIds: string[], history?: { ok: boolean; face?: number }[]): DuelContext | null {
  const q = row?.question
  const cfg = q ? getFormat(q.format).duel : undefined
  if (!row || !q || !cfg) return null
  const h = history ?? st.duels?.[row.id] ?? []
  const status = duelStatus(teamIds, st.index, cfg.lives(q.content), cfg.kind(q.content), cfg.itemCount(q.content), h)
  return { cfg, content: q.content, key: row.id, history: h, status }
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
            teamId: g.teamId, value: g.value, verdict: f.turns!.judge(content, g.value),
          })),
        }
      }
      const dc = duelContext(row, s, teams.map((t) => t.id))
      if (dc && s.round.key === dc.key) {
        const { cfg, content, history, status } = dc
        const ids = teams.map((t) => t.id)
        const lastJ = history[history.length - 1]
        let last: NonNullable<NonNullable<typeof round.duel>['last']> | null = null
        if (lastJ) {
          const judged = duelStatus(ids, s.index, cfg.lives(content), cfg.kind(content), cfg.itemCount(content), history.slice(0, -1)).turnTeamId
          const idx = cfg.kind(content) === 'list' ? history.length - 1 : lastJ.face
          const inRange = idx !== undefined && idx >= 0 && idx < cfg.itemCount(content)
          if (judged && idx !== undefined && inRange) {
            const r = cfg.reveal(content, idx)
            last = { teamId: judged, ok: lastJ.ok, text: r.text, ...(r.image ? { image: r.image } : {}) }
          } else if (judged) {
            last = { teamId: judged, ok: false, text: 'Raté' }
          }
        }
        round.duel = {
          teams: ids.map((teamId) => ({ teamId, lives: status.lives[teamId], alive: status.alive.includes(teamId) })),
          turnTeamId: s.round.status === 'open' ? status.turnTeamId : null,
          last,
          cited: status.cited.filter((index) => index >= 0 && index < cfg.itemCount(content)).map((index) => {
            const r = cfg.reveal(content, index)
            return { index, name: r.text, image: r.image ?? '' }
          }),
          winnerTeamId: status.winnerTeamId,
          exhausted: status.exhausted,
          n: history.length,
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
    current = { itemId: row.id, kind: row.kind, label: row.label, step: s.step, stepStartedAt: s.stepStartedAt ?? null, steps: meta.steps, view, round }
  }
  return {
    code: game.code, version: game.version, serverNow: Date.now(), phase: s.phase, closed: !!s.closed, overlay: s.overlay,
    teams: teams.map((t) => {
      const ps = players.filter((p) => p.teamId === t.id)
      return { id: t.id, name: t.name, color: t.color, score: scores[t.id] ?? 0, players: ps.length, nicknames: ps.map((p) => p.nickname) }
    }),
    unassigned: players.filter((p) => p.teamId === null).map((p) => p.nickname),
    current,
  }
}
