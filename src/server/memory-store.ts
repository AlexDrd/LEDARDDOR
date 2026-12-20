import { CodeTakenError } from './store'
import type {
  AttemptRow, GameRow, GameStore, PlayerRow, QuizItemRow, ScoreEventRow, TeamRow, WinRow,
} from './store'
import type { GameState } from '@/engine/types'

export class MemoryGameStore implements GameStore {
  private seq = 0
  private games = new Map<string, { row: GameRow; seq: number }>()
  private teams = new Map<string, TeamRow>()
  private players = new Map<string, { row: PlayerRow; seq: number }>()
  private attempts = new Map<string, { row: AttemptRow; seq: number }>()
  private wins = new Map<string, WinRow>()
  private scoreEvents: { row: ScoreEventRow; seq: number }[] = []
  private quizzes = new Map<string, QuizItemRow[]>()
  private titles = new Map<string, string>()
  private played = new Map<string, Set<string>>()

  seedQuiz(quizId: string, items: QuizItemRow[], title?: string): void {
    if (title !== undefined) this.titles.set(quizId, title)
    this.quizzes.set(quizId, structuredClone(items))
  }

  async createGame(input: {
    code: string; quizId: string; hostChannel: string; state: GameState; teams: { name: string; color: string }[]
  }): Promise<GameRow> {
    for (const { row } of this.games.values()) {
      if (row.code === input.code) throw new CodeTakenError(`Code déjà pris : ${input.code}`)
    }
    const row: GameRow = {
      id: crypto.randomUUID(), code: input.code, quizId: input.quizId,
      hostChannel: input.hostChannel, state: structuredClone(input.state), version: 1,
    }
    this.games.set(row.id, { row, seq: this.seq++ })
    input.teams.forEach((t, position) => {
      const team: TeamRow = { id: crypto.randomUUID(), gameId: row.id, name: t.name, color: t.color, position }
      this.teams.set(team.id, team)
    })
    return structuredClone(row)
  }

  async getGameByCode(code: string): Promise<GameRow | null> {
    for (const { row } of this.games.values()) if (row.code === code) return structuredClone(row)
    return null
  }

  async listActiveGames(): Promise<GameRow[]> {
    return [...this.games.values()]
      .filter((g) => g.row.state.phase !== 'ended')
      .sort((a, b) => b.seq - a.seq)
      .map((g) => structuredClone(g.row))
  }

  async updateGameState(gameId: string, expectedVersion: number, state: GameState): Promise<boolean> {
    const g = this.games.get(gameId)
    if (!g || g.row.version !== expectedVersion) return false
    g.row = { ...g.row, state: structuredClone(state), version: g.row.version + 1 }
    return true
  }

  async touchGame(gameId: string): Promise<number> {
    const g = this.games.get(gameId)
    if (!g) throw new Error(`Partie introuvable : ${gameId}`)
    g.row = { ...g.row, version: g.row.version + 1 }
    return g.row.version
  }

  async updateTeam(teamId: string, patch: { name?: string; color?: string }): Promise<void> {
    const t = this.teams.get(teamId)
    if (t) this.teams.set(teamId, { ...t, ...patch })
  }

  async listTeams(gameId: string): Promise<TeamRow[]> {
    return [...this.teams.values()]
      .filter((t) => t.gameId === gameId)
      .sort((a, b) => a.position - b.position)
      .map((t) => structuredClone(t))
  }

  async createPlayer(input: Parameters<GameStore['createPlayer']>[0]): Promise<PlayerRow> {
    const row: PlayerRow = { id: crypto.randomUUID(), ...input }
    this.players.set(row.id, { row, seq: this.seq++ })
    return structuredClone(row)
  }

  async findPlayerByTokenHash(gameId: string, tokenHash: string): Promise<PlayerRow | null> {
    for (const { row } of this.players.values()) {
      if (row.gameId === gameId && row.tokenHash === tokenHash) return structuredClone(row)
    }
    return null
  }

  async updatePlayerTeam(playerId: string, teamId: string | null): Promise<void> {
    const p = this.players.get(playerId)
    if (p) p.row = { ...p.row, teamId }
  }

  async deletePlayer(playerId: string): Promise<void> {
    this.players.delete(playerId)
    for (const [id, a] of this.attempts) if (a.row.playerId === playerId) this.attempts.delete(id)
    for (const w of this.wins.values()) if (w.playerId === playerId) w.playerId = null
  }

  async listPlayers(gameId: string): Promise<PlayerRow[]> {
    return [...this.players.values()]
      .filter((p) => p.row.gameId === gameId)
      .sort((a, b) => a.seq - b.seq)
      .map((p) => structuredClone(p.row))
  }

  async insertAttempt(input: Omit<AttemptRow, 'id' | 'createdAt'>): Promise<AttemptRow> {
    const row: AttemptRow = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...input }
    this.attempts.set(row.id, { row, seq: this.seq++ })
    return structuredClone(row)
  }

  async getAttempt(attemptId: string): Promise<AttemptRow | null> {
    const a = this.attempts.get(attemptId)
    return a ? structuredClone(a.row) : null
  }

  async listAttempts(gameId: string, roundKey: string, limit: number): Promise<AttemptRow[]> {
    return [...this.attempts.values()]
      .filter((a) => a.row.gameId === gameId && a.row.roundKey === roundKey)
      .sort((a, b) => b.seq - a.seq)
      .slice(0, limit)
      .map((a) => structuredClone(a.row))
  }

  async latestAttemptPerTeam(gameId: string, roundKey: string, teamIds: string[]): Promise<AttemptRow[]> {
    const best = new Map<string, { row: AttemptRow; seq: number }>()
    for (const a of this.attempts.values()) {
      if (a.row.gameId !== gameId || a.row.roundKey !== roundKey || !teamIds.includes(a.row.teamId)) continue
      const cur = best.get(a.row.teamId)
      if (!cur || a.seq > cur.seq) best.set(a.row.teamId, a)
    }
    return [...best.values()].sort((a, b) => b.seq - a.seq).map((a) => structuredClone(a.row))
  }

  // Décision synchrone avant tout await : atomique en JS mono-thread.
  async claimWin(win: WinRow): Promise<boolean> {
    const key = `${win.gameId}\u0000${win.roundKey}`
    if (this.wins.has(key)) return false
    this.wins.set(key, structuredClone(win))
    return true
  }

  async listWins(gameId: string): Promise<WinRow[]> {
    return [...this.wins.values()].filter((w) => w.gameId === gameId).map((w) => structuredClone(w))
  }

  async addScoreEvent(input: Omit<ScoreEventRow, 'id' | 'createdAt'>): Promise<void> {
    const row: ScoreEventRow = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...input }
    this.scoreEvents.push({ row, seq: this.seq++ })
  }

  async listScoreEvents(gameId: string): Promise<ScoreEventRow[]> {
    return this.scoreEvents.filter((e) => e.row.gameId === gameId).map((e) => structuredClone(e.row))
  }

  async getQuizItems(quizId: string): Promise<QuizItemRow[]> {
    const items = this.quizzes.get(quizId) ?? []
    return structuredClone([...items].sort((a, b) => a.position - b.position))
  }

  async getQuizTitles(quizIds: string[]): Promise<Record<string, string>> {
    return Object.fromEntries(quizIds.flatMap((id) => (this.titles.has(id) ? [[id, this.titles.get(id)!]] : [])))
  }

  async updateQuestionContent(questionId: string, content: unknown): Promise<void> {
    for (const items of this.quizzes.values()) {
      for (const it of items) if (it.question?.id === questionId) it.question.content = structuredClone(content)
    }
  }

  async recordPlayed(gameId: string, questionIds: string[]): Promise<void> {
    const set = this.played.get(gameId) ?? new Set<string>()
    questionIds.forEach((id) => set.add(id))
    this.played.set(gameId, set)
  }
}
