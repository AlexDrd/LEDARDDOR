import type { SupabaseClient } from '@supabase/supabase-js'
import type { GameState } from '@/engine/types'
import {
  CodeTakenError,
  type AttemptRow, type GameRow, type GameStore, type PlayerRow, type QuizItemRow,
  type ScoreEventRow, type TeamRow, type WinRow,
} from './store'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>

function check<T>(res: { data: T; error: { message: string; code?: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} : ${res.error.message}`)
  return res.data
}

const toGame = (r: Row): GameRow => ({
  id: r.id, code: r.code, quizId: r.quiz_id, hostChannel: r.host_channel, state: r.state as GameState, version: r.version,
})
const toTeam = (r: Row): TeamRow => ({ id: r.id, gameId: r.game_id, name: r.name, color: r.color, position: r.position })
const toPlayer = (r: Row): PlayerRow => ({
  id: r.id, gameId: r.game_id, teamId: r.team_id, nickname: r.nickname, tokenHash: r.token_hash,
})
const toAttempt = (r: Row): AttemptRow => ({
  id: r.id, gameId: r.game_id, roundKey: r.round_key, playerId: r.player_id, teamId: r.team_id,
  text: r.text, accepted: r.accepted, createdAt: r.created_at,
})
const toWin = (r: Row): WinRow => ({
  gameId: r.game_id, roundKey: r.round_key, teamId: r.team_id, playerId: r.player_id, answer: r.answer, source: r.source,
})
const toEvent = (r: Row): ScoreEventRow => ({
  id: r.id, gameId: r.game_id, teamId: r.team_id, points: r.points, reason: r.reason, roundKey: r.round_key, createdAt: r.created_at,
})

export class SupabaseGameStore implements GameStore {
  /** Thèmes créés par seedQuiz (nettoyage des tests). */
  readonly seededThemeIds: string[] = []

  constructor(private db: SupabaseClient) {}

  async createGame(input: Parameters<GameStore['createGame']>[0]): Promise<GameRow> {
    const res = await this.db.from('games').insert({
      code: input.code, quiz_id: input.quizId, host_channel: input.hostChannel, state: input.state,
    }).select().single()
    if (res.error) {
      if (res.error.code === '23505') throw new CodeTakenError(input.code)
      throw new Error(`createGame : ${res.error.message}`)
    }
    const game = toGame(res.data)
    check(await this.db.from('teams').insert(
      input.teams.map((t, i) => ({ game_id: game.id, name: t.name, color: t.color, position: i })),
    ), 'createGame(équipes)')
    return game
  }

  async getGameByCode(code: string): Promise<GameRow | null> {
    const r = check(await this.db.from('games').select().eq('code', code).maybeSingle(), 'getGameByCode')
    return r ? toGame(r) : null
  }

  async listActiveGames(): Promise<GameRow[]> {
    const rows = check(
      await this.db.from('games').select().neq('state->>phase', 'ended').order('seq', { ascending: false }),
      'listActiveGames',
    )
    return (rows as Row[]).map(toGame)
  }

  async updateGameState(gameId: string, expectedVersion: number, state: GameState): Promise<boolean> {
    const patch: Row = { state, version: expectedVersion + 1 }
    if (state.phase === 'ended') patch.ended_at = new Date().toISOString()
    const rows = check(
      await this.db.from('games').update(patch).eq('id', gameId).eq('version', expectedVersion).select('id'),
      'updateGameState',
    )
    return (rows as Row[]).length > 0
  }

  async touchGame(gameId: string): Promise<number> {
    const v = check(await this.db.rpc('touch_game', { p_game_id: gameId }), 'touchGame')
    if (typeof v !== 'number') throw new Error('touchGame : partie introuvable')
    return v
  }

  async updateTeam(teamId: string, patch: { name?: string; color?: string }): Promise<void> {
    check(await this.db.from('teams').update(patch).eq('id', teamId), 'updateTeam')
  }

  async listTeams(gameId: string): Promise<TeamRow[]> {
    const rows = check(await this.db.from('teams').select().eq('game_id', gameId).order('position'), 'listTeams')
    return (rows as Row[]).map(toTeam)
  }

  async createPlayer(input: Parameters<GameStore['createPlayer']>[0]): Promise<PlayerRow> {
    const r = check(await this.db.from('players').insert({
      game_id: input.gameId, team_id: input.teamId, nickname: input.nickname, token_hash: input.tokenHash,
    }).select().single(), 'createPlayer')
    return toPlayer(r)
  }

  async findPlayerByTokenHash(gameId: string, tokenHash: string): Promise<PlayerRow | null> {
    const r = check(
      await this.db.from('players').select().eq('game_id', gameId).eq('token_hash', tokenHash).maybeSingle(),
      'findPlayerByTokenHash',
    )
    return r ? toPlayer(r) : null
  }

  async updatePlayerTeam(playerId: string, teamId: string | null): Promise<void> {
    check(await this.db.from('players').update({ team_id: teamId }).eq('id', playerId), 'updatePlayerTeam')
  }

  async deletePlayer(playerId: string): Promise<void> {
    check(await this.db.from('players').delete().eq('id', playerId), 'deletePlayer')
  }

  async listPlayers(gameId: string): Promise<PlayerRow[]> {
    const rows = check(await this.db.from('players').select().eq('game_id', gameId).order('seq'), 'listPlayers')
    return (rows as Row[]).map(toPlayer)
  }

  async insertAttempt(input: Parameters<GameStore['insertAttempt']>[0]): Promise<AttemptRow> {
    const r = check(await this.db.from('answer_attempts').insert({
      game_id: input.gameId, round_key: input.roundKey, player_id: input.playerId, team_id: input.teamId,
      text: input.text, accepted: input.accepted,
    }).select().single(), 'insertAttempt')
    return toAttempt(r)
  }

  async getAttempt(attemptId: string): Promise<AttemptRow | null> {
    const r = check(await this.db.from('answer_attempts').select().eq('id', attemptId).maybeSingle(), 'getAttempt')
    return r ? toAttempt(r) : null
  }

  async listAttempts(gameId: string, roundKey: string, limit: number): Promise<AttemptRow[]> {
    const rows = check(
      await this.db.from('answer_attempts').select().eq('game_id', gameId).eq('round_key', roundKey)
        .order('seq', { ascending: false }).limit(limit),
      'listAttempts',
    )
    return (rows as Row[]).map(toAttempt)
  }

  /** Une petite requête par équipe (2 à 4), en parallèle : même tri que listAttempts, sans limite globale ni migration. */
  async latestAttemptPerTeam(gameId: string, roundKey: string, teamIds: string[]): Promise<AttemptRow[]> {
    const rows = await Promise.all(teamIds.map(async (teamId) => {
      const r = check(
        await this.db.from('answer_attempts').select().eq('game_id', gameId).eq('round_key', roundKey).eq('team_id', teamId)
          .order('seq', { ascending: false }).limit(1).maybeSingle(),
        'latestAttemptPerTeam',
      )
      return r ? toAttempt(r) : null
    }))
    return rows.filter((r): r is AttemptRow => r !== null).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  }

  async claimWin(win: WinRow): Promise<boolean> {
    const rows = check(
      await this.db.from('round_wins').upsert({
        game_id: win.gameId, round_key: win.roundKey, team_id: win.teamId, player_id: win.playerId,
        answer: win.answer, source: win.source,
      }, { onConflict: 'game_id,round_key', ignoreDuplicates: true }).select('game_id'),
      'claimWin',
    )
    return (rows as Row[]).length > 0
  }

  async listWins(gameId: string): Promise<WinRow[]> {
    const rows = check(await this.db.from('round_wins').select().eq('game_id', gameId), 'listWins')
    return (rows as Row[]).map(toWin)
  }

  async addScoreEvent(input: Parameters<GameStore['addScoreEvent']>[0]): Promise<void> {
    check(await this.db.from('score_events').insert({
      game_id: input.gameId, team_id: input.teamId, points: input.points, reason: input.reason, round_key: input.roundKey,
    }), 'addScoreEvent')
  }

  async listScoreEvents(gameId: string): Promise<ScoreEventRow[]> {
    const rows = check(await this.db.from('score_events').select().eq('game_id', gameId).order('created_at'), 'listScoreEvents')
    return (rows as Row[]).map(toEvent)
  }

  async getQuizItems(quizId: string): Promise<QuizItemRow[]> {
    const rows = check(
      await this.db.from('quiz_items')
        .select('id, position, kind, label, question:questions(id, format, content, points)')
        .eq('quiz_id', quizId).order('position'),
      'getQuizItems',
    )
    return (rows as Row[]).map((r) => ({
      id: r.id, position: r.position, kind: r.kind, label: r.label,
      question: r.question
        ? { id: r.question.id, format: r.question.format, content: r.question.content, points: r.question.points }
        : null,
    }))
  }

  async getQuizTitles(quizIds: string[]): Promise<Record<string, string>> {
    if (quizIds.length === 0) return {}
    const rows = check(await this.db.from('quizzes').select('id, title').in('id', [...new Set(quizIds)]), 'getQuizTitles')
    return Object.fromEntries((rows as Row[]).map((r) => [r.id, r.title]))
  }

  async updateQuestionContent(questionId: string, content: unknown): Promise<void> {
    check(await this.db.from('questions').update({ content }).eq('id', questionId), 'updateQuestionContent')
  }

  async recordPlayed(gameId: string, questionIds: string[]): Promise<void> {
    if (questionIds.length === 0) return
    check(
      await this.db.from('played_questions').upsert(
        questionIds.map((q) => ({ question_id: q, game_id: gameId })),
        { onConflict: 'question_id,game_id', ignoreDuplicates: true },
      ),
      'recordPlayed',
    )
  }

  /** Insère un thème, les questions, le quiz et ses éléments (tests et amorçage). */
  async seedQuiz(quizId: string, items: QuizItemRow[]): Promise<void> {
    const theme = check(await this.db.from('themes').insert({ name: 'Thème de test' }).select('id').single(), 'seedQuiz(thème)') as Row
    this.seededThemeIds.push(theme.id)
    const questions = items.filter((i) => i.question).map((i) => ({
      id: i.question!.id, theme_id: theme.id, format: i.question!.format,
      content: i.question!.content, points: i.question!.points,
    }))
    if (questions.length) check(await this.db.from('questions').insert(questions), 'seedQuiz(questions)')
    check(await this.db.from('quizzes').upsert({ id: quizId, title: 'Quiz de test' }, { onConflict: 'id', ignoreDuplicates: true }), 'seedQuiz(quiz)')
    if (items.length) {
      check(await this.db.from('quiz_items').insert(items.map((i) => ({
        id: i.id, quiz_id: quizId, position: i.position, kind: i.kind, label: i.label, question_id: i.question?.id ?? null,
      }))), 'seedQuiz(éléments)')
    }
  }
}
