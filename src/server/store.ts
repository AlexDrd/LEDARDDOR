import type { ProgrammeGame } from '@/engine/snapshot'
import type { GameState, ItemKind } from '@/engine/types'
import type { FormatId } from '@/formats/types'

export interface GameRow { id: string; code: string; quizId: string; hostChannel: string; state: GameState; version: number }
export interface TeamRow { id: string; gameId: string; name: string; color: string; position: number }
/** `teamId` null : joueur arrivé au salon, pas encore placé par l'animateur. */
export interface PlayerRow { id: string; gameId: string; teamId: string | null; nickname: string; tokenHash: string }
export interface AttemptRow { id: string; gameId: string; roundKey: string; playerId: string; teamId: string; text: string; accepted: boolean; createdAt: string }
export interface WinRow { gameId: string; roundKey: string; teamId: string; playerId: string | null; answer: string; source: 'auto' | 'host' }
export interface ScoreEventRow { id: string; gameId: string; teamId: string; points: number; reason: 'round' | 'bonus' | 'correction'; roundKey: string | null; createdAt: string }
export interface QuizItemRow {
  id: string
  position: number
  kind: ItemKind
  label: string | null
  question: { id: string; format: FormatId; content: unknown; points: number } | null
  /** Écran d'annonce (élément virtuel 'intro') : le jeu qui suit. */
  intro?: GameIntro
  /** Titre « Au programme » : les jeux du quiz, présentés un par un. */
  programme?: ProgrammeGame[]
}

/** Écran virtuel : annonce d'un jeu (`surprise` : en deux temps, la catégorie surprise puis le jeu), ou (`board`) tableau encore vide (drapeaux, têtes) avant sa première question. */
export interface GameIntro { format: FormatId; variant?: string; surprise?: boolean; board?: { number: number; count: number; size: number } }

export class CodeTakenError extends Error {}

export interface GameStore {
  createGame(input: { code: string; quizId: string; hostChannel: string; state: GameState; teams: { name: string; color: string }[] }): Promise<GameRow> // CodeTakenError si code existant
  getGameByCode(code: string): Promise<GameRow | null>
  listActiveGames(): Promise<GameRow[]> // phase ≠ 'ended', plus récentes d'abord
  updateGameState(gameId: string, expectedVersion: number, state: GameState): Promise<boolean> // version+1 si expectedVersion correspond
  touchGame(gameId: string): Promise<number> // version+1 inconditionnel et atomique, renvoie la nouvelle version
  listTeams(gameId: string): Promise<TeamRow[]> // triées par position
  updateTeam(teamId: string, patch: { name?: string; color?: string }): Promise<void>
  createPlayer(input: { gameId: string; teamId: string | null; nickname: string; tokenHash: string }): Promise<PlayerRow>
  findPlayerByTokenHash(gameId: string, tokenHash: string): Promise<PlayerRow | null>
  updatePlayerTeam(playerId: string, teamId: string | null): Promise<void>
  deletePlayer(playerId: string): Promise<void> // ses réponses partent avec lui ; les points, à l'équipe, restent
  listPlayers(gameId: string): Promise<PlayerRow[]> // par ordre d'arrivée
  insertAttempt(input: Omit<AttemptRow, 'id' | 'createdAt'>): Promise<AttemptRow>
  getAttempt(attemptId: string): Promise<AttemptRow | null>
  listAttempts(gameId: string, roundKey: string, limit: number): Promise<AttemptRow[]> // plus récentes d'abord
  /** Tentative la plus récente de chaque équipe de `teamIds` (absente si l'équipe n'a rien envoyé), quel que soit le volume. */
  latestAttemptPerTeam(gameId: string, roundKey: string, teamIds: string[]): Promise<AttemptRow[]>
  claimWin(win: WinRow): Promise<boolean> // atomique : false si (gameId, roundKey) déjà gagné
  listWins(gameId: string): Promise<WinRow[]>
  addScoreEvent(input: Omit<ScoreEventRow, 'id' | 'createdAt'>): Promise<void>
  listScoreEvents(gameId: string): Promise<ScoreEventRow[]>
  getQuizItems(quizId: string): Promise<QuizItemRow[]> // triés par position
  getQuizTitles(quizIds: string[]): Promise<Record<string, string>> // quiz inconnus absents
  /** Remplace le contenu d'une question de la banque (mots ajoutés en direct au duel orthographe). */
  updateQuestionContent(questionId: string, content: unknown): Promise<void>
  recordPlayed(gameId: string, questionIds: string[]): Promise<void>
}
