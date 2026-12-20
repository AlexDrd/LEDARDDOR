import { describe, it, expect, beforeEach } from 'vitest'
import { CodeTakenError, type GameStore, type QuizItemRow } from '@/server/store'
import type { GameState } from '@/engine/types'

type SeedableStore = GameStore & { seedQuiz(quizId: string, items: QuizItemRow[]): Promise<void> | void }

export const QUIZ_ID = crypto.randomUUID()
const lobby: GameState = { phase: 'lobby', index: 0, step: 0, overlay: null, round: null }
const teamsInput = [
  { name: 'Rouge', color: '#f00' },
  { name: 'Bleu', color: '#00f' },
]

export function runStoreContract(name: string, makeStore: () => Promise<SeedableStore>): void {
  describe(name, () => {
    let store: SeedableStore
    beforeEach(async () => {
      store = await makeStore()
    })

    const newGame = (code = 'ABCD') =>
      store.createGame({ code, quizId: QUIZ_ID, hostChannel: 'host-' + code, state: lobby, teams: teamsInput })

    it('createGame puis getGameByCode renvoient la partie en version 1 avec équipes triées', async () => {
      const created = await newGame()
      expect(created.version).toBe(1)
      const found = await store.getGameByCode('ABCD')
      expect(found).toEqual(created)
      expect(found?.state).toEqual(lobby)
      const teams = await store.listTeams(created.id)
      expect(teams.map((t) => t.name)).toEqual(['Rouge', 'Bleu'])
      expect(teams.map((t) => t.position)).toEqual([0, 1])
      expect(await store.getGameByCode('ZZZZ')).toBeNull()
    })

    it('un code déjà pris lève CodeTakenError', async () => {
      await newGame()
      await expect(newGame()).rejects.toBeInstanceOf(CodeTakenError)
    })

    it('listActiveGames exclut les parties terminées, plus récentes d\'abord', async () => {
      const a = await newGame('AAAA')
      const b = await newGame('BBBB')
      const c = await newGame('CCCC')
      await store.updateGameState(b.id, 1, { ...lobby, phase: 'ended' })
      const active = await store.listActiveGames()
      expect(active.map((g) => g.code)).toEqual(['CCCC', 'AAAA'])
      expect(active.map((g) => g.id)).toEqual([c.id, a.id])
    })

    it('updateGameState: bonne version incrémente, version périmée ne change rien', async () => {
      const g = await newGame()
      const next: GameState = { ...lobby, phase: 'playing' }
      expect(await store.updateGameState(g.id, 1, next)).toBe(true)
      const after = await store.getGameByCode('ABCD')
      expect(after?.version).toBe(2)
      expect(after?.state.phase).toBe('playing')
      expect(await store.updateGameState(g.id, 1, { ...lobby, phase: 'ended' })).toBe(false)
      const still = await store.getGameByCode('ABCD')
      expect(still?.version).toBe(2)
      expect(still?.state.phase).toBe('playing')
    })

    it('touchGame: version+1 et la ligne le reflète', async () => {
      const g = await newGame()
      expect(await store.touchGame(g.id)).toBe(2)
      expect((await store.getGameByCode('ABCD'))?.version).toBe(2)
    })

    it('touchGame: 20 appels concurrents → +20, valeurs distinctes', async () => {
      const g = await newGame()
      const vs = await Promise.all(Array.from({ length: 20 }, () => store.touchGame(g.id)))
      expect(new Set(vs).size).toBe(20)
      expect((await store.getGameByCode('ABCD'))?.version).toBe(1 + 20)
    })

    it('claimWin en concurrence: exactement un true', async () => {
      const g = await newGame()
      const teams = await store.listTeams(g.id)
      const calls = Array.from({ length: 20 }, (_, i) =>
        store.claimWin({
          gameId: g.id,
          roundKey: 'r1',
          teamId: teams[i % 2].id,
          playerId: null,
          answer: 'x' + i,
          source: 'auto',
        }),
      )
      const results = await Promise.all(calls)
      expect(results.filter(Boolean)).toHaveLength(1)
      expect(await store.listWins(g.id)).toHaveLength(1)
      const other = await store.claimWin({
        gameId: g.id, roundKey: 'r2', teamId: teams[0].id, playerId: null, answer: 'y', source: 'host',
      })
      expect(other).toBe(true)
    })

    it('listAttempts: plus récentes d\'abord et respecte limit', async () => {
      const g = await newGame()
      const [t] = await store.listTeams(g.id)
      const p = await store.createPlayer({ gameId: g.id, teamId: t.id, nickname: 'a', tokenHash: 'h' })
      for (let i = 0; i < 5; i++) {
        await store.insertAttempt({
          gameId: g.id, roundKey: 'r1', playerId: p.id, teamId: t.id, text: 't' + i, accepted: false,
        })
      }
      await store.insertAttempt({
        gameId: g.id, roundKey: 'r2', playerId: p.id, teamId: t.id, text: 'other', accepted: true,
      })
      const list = await store.listAttempts(g.id, 'r1', 3)
      expect(list.map((a) => a.text)).toEqual(['t4', 't3', 't2'])
      const one = await store.getAttempt(list[0].id)
      expect(one?.text).toBe('t4')
      expect(await store.getAttempt(crypto.randomUUID())).toBeNull()
    })

    it('latestAttemptPerTeam: la plus récente de chaque équipe, quel que soit le volume', async () => {
      const g = await newGame()
      const [t1, t2] = await store.listTeams(g.id)
      const p1 = await store.createPlayer({ gameId: g.id, teamId: t1.id, nickname: 'a', tokenHash: 'h1' })
      const p2 = await store.createPlayer({ gameId: g.id, teamId: t2.id, nickname: 'b', tokenHash: 'h2' })
      const ins = (p: typeof p1, roundKey: string, text: string) =>
        store.insertAttempt({ gameId: g.id, roundKey, playerId: p.id, teamId: p.teamId!, text, accepted: false })
      await ins(p1, 'r1', 'a0')
      await ins(p1, 'r1', 'a1')
      for (let i = 0; i < 5; i++) await ins(p2, 'r1', 'b' + i)
      await ins(p1, 'r2', 'other')
      const list = await store.latestAttemptPerTeam(g.id, 'r1', [t1.id, t2.id])
      expect(list.map((a) => [a.teamId, a.text]).sort()).toEqual([[t1.id, 'a1'], [t2.id, 'b4']].sort())
      expect(await store.latestAttemptPerTeam(g.id, 'r3', [t1.id, t2.id])).toEqual([])
      expect(await store.latestAttemptPerTeam(g.id, 'r1', [])).toEqual([])
    })

    it('findPlayerByTokenHash retrouve le joueur; updatePlayerTeam le déplace', async () => {
      const g = await newGame()
      const [t1, t2] = await store.listTeams(g.id)
      const p = await store.createPlayer({ gameId: g.id, teamId: t1.id, nickname: 'zoe', tokenHash: 'hash1' })
      expect((await store.findPlayerByTokenHash(g.id, 'hash1'))?.id).toBe(p.id)
      expect(await store.findPlayerByTokenHash(g.id, 'other')).toBeNull()
      await store.updatePlayerTeam(p.id, t2.id)
      expect((await store.findPlayerByTokenHash(g.id, 'hash1'))?.teamId).toBe(t2.id)
    })

    it('updateTeam change le nom et/ou la couleur', async () => {
      const g = await newGame()
      const [t1] = await store.listTeams(g.id)
      await store.updateTeam(t1.id, { color: '#123456' })
      expect((await store.listTeams(g.id))[0]).toMatchObject({ name: t1.name, color: '#123456' })
      await store.updateTeam(t1.id, { name: 'Neuf' })
      expect((await store.listTeams(g.id))[0]).toMatchObject({ name: 'Neuf', color: '#123456' })
    })

    it('un joueur peut être sans équipe, puis placé, puis retiré', async () => {
      const g = await newGame()
      const [t1] = await store.listTeams(g.id)
      const p = await store.createPlayer({ gameId: g.id, teamId: null, nickname: 'léa', tokenHash: 'hash-null' })
      expect(p.teamId).toBeNull()
      await store.updatePlayerTeam(p.id, t1.id)
      expect((await store.findPlayerByTokenHash(g.id, 'hash-null'))?.teamId).toBe(t1.id)
      await store.updatePlayerTeam(p.id, null)
      expect((await store.listPlayers(g.id)).find((x) => x.id === p.id)?.teamId).toBeNull()
    })

    it('deletePlayer supprime ses réponses, garde la manche gagnée à son équipe', async () => {
      const g = await newGame()
      const [t1] = await store.listTeams(g.id)
      const p = await store.createPlayer({ gameId: g.id, teamId: t1.id, nickname: 'zoe', tokenHash: 'hash-del' })
      await store.insertAttempt({ gameId: g.id, roundKey: 'r-del', playerId: p.id, teamId: t1.id, text: 'x', accepted: true })
      await store.claimWin({ gameId: g.id, roundKey: 'r-del', teamId: t1.id, playerId: p.id, answer: 'x', source: 'auto' })
      await store.deletePlayer(p.id)
      expect(await store.findPlayerByTokenHash(g.id, 'hash-del')).toBeNull()
      expect(await store.listAttempts(g.id, 'r-del', 10)).toEqual([])
      expect(await store.listWins(g.id)).toMatchObject([{ teamId: t1.id, playerId: null }])
    })

    it('listPlayers renvoie les joueurs dans l\'ordre d\'arrivée', async () => {
      const g = await newGame()
      const [t] = await store.listTeams(g.id)
      for (const n of ['un', 'deux', 'trois']) {
        await store.createPlayer({ gameId: g.id, teamId: t.id, nickname: n, tokenHash: 'h-' + n })
      }
      expect((await store.listPlayers(g.id)).map((p) => p.nickname)).toEqual(['un', 'deux', 'trois'])
    })

    it('addScoreEvent / listScoreEvents', async () => {
      const g = await newGame()
      const [t] = await store.listTeams(g.id)
      await store.addScoreEvent({ gameId: g.id, teamId: t.id, points: 3, reason: 'round', roundKey: 'r1' })
      await store.addScoreEvent({ gameId: g.id, teamId: t.id, points: -1, reason: 'correction', roundKey: null })
      const ev = await store.listScoreEvents(g.id)
      expect(ev.map((e) => e.points).sort()).toEqual([-1, 3])
    })

    it('getQuizItems renvoie les éléments triés par position', async () => {
      const quizId = crypto.randomUUID()
      const [i0, i1, i2, qq] = [0, 1, 2, 3].map(() => crypto.randomUUID())
      await store.seedQuiz(quizId, [
        { id: i2, position: 2, kind: 'scores', label: null, question: null },
        { id: i0, position: 0, kind: 'title', label: 'Intro', question: null },
        {
          id: i1, position: 1, kind: 'question', label: null,
          question: { id: qq, format: 'swap-face', content: { a: 1 }, points: 2 },
        },
      ])
      expect((await store.getQuizItems(quizId)).map((i) => i.id)).toEqual([i0, i1, i2])
      expect(await store.getQuizItems(crypto.randomUUID())).toEqual([])
    })

    it('recordPlayed résout et est idempotent', async () => {
      const g = await newGame()
      const qq = crypto.randomUUID()
      await store.seedQuiz(QUIZ_ID, [
        {
          id: crypto.randomUUID(), position: 0, kind: 'question', label: null,
          question: { id: qq, format: 'swap-face', content: {}, points: 1 },
        },
      ])
      await expect(store.recordPlayed(g.id, [qq])).resolves.toBeUndefined()
      await expect(store.recordPlayed(g.id, [qq])).resolves.toBeUndefined()
    })
  })
}
