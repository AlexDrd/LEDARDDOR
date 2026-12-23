import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryGameStore } from '@/server/memory-store'
import { RecordingBroadcaster } from '@/server/broadcaster'
import {
  createGame, getPublicSnapshot, hostAction, joinGame, simulateTurnGuess, submitAnswer, tickGame, type Deps,
} from '@/server/game-service'
import type { QuizItemRow } from '@/server/store'

const quizId = crypto.randomUUID()
const itemId = crypto.randomUUID()
const items: QuizItemRow[] = [{
  id: itemId, position: 0, kind: 'question', label: null,
  question: {
    id: crypto.randomUUID(), format: 'juste-prix', points: 3,
    content: {
      seconds: 60,
      items: [
        { id: 'aaaaaa', name: 'A', image: 'a.jpg', price: 100 },
        { id: 'bbbbbb', name: 'B', image: 'b.jpg', price: 500 },
      ],
    },
  },
}]
// total = 600

interface Ctx { d: Deps; store: MemoryGameStore; code: string; teamA: string; teamB: string; a1: string; a2: string; b1: string }
let c: Ctx


/** Rejoint puis est placé par l'animateur (les joueurs arrivent sans équipe). */
async function joinTo(d: Deps, code: string, nickname: string, teamId: string) {
  const r = await joinGame(d, code, { nickname })
  await hostAction(d, code, { type: 'assignPlayer', playerId: r.playerId, teamId })
  return r
}

beforeEach(async () => {
  const store = new MemoryGameStore()
  store.seedQuiz(quizId, items)
  const d: Deps = { store, broadcaster: new RecordingBroadcaster() }
  const { code } = await createGame(d, { quizId, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] })
  const g = (await store.getGameByCode(code))!
  const [ta, tb] = await store.listTeams(g.id)
  const a1 = await joinTo(d, code, 'a1', ta.id)
  const a2 = await joinTo(d, code, 'a2', ta.id)
  const b1 = await joinTo(d, code, 'b1', tb.id)
  c = { d, store, code, teamA: ta.id, teamB: tb.id, a1: a1.token, a2: a2.token, b1: b1.token }
  await hostAction(d, code, { type: 'start' })
  await hostAction(d, code, { type: 'next' }) // étape 1 : manche ouverte, équipe A a la main
})
afterEach(() => vi.useRealTimers())

const turn = async () => (await getPublicSnapshot(c.d, c.code)).current!.round!.turn!

describe('service tour par tour', () => {
  it('singe choqué seulement pour un prix complètement à côté (deux fois trop haut ou trop bas)', async () => {
    c.d.wrongFx = () => 0.99
    const wrong = async () => (await getPublicSnapshot(c.d, c.code)).fx?.wrong
    await submitAnswer(c.d, c.code, c.a1, '301') // total : 600
    await submitAnswer(c.d, c.code, c.b1, '1199')
    expect(await wrong()).toBeUndefined()
    await submitAnswer(c.d, c.code, c.a1, '1200')
    expect(await wrong()).toMatchObject({ n: 1, teamId: c.teamA, random: true })
    expect((await wrong())!.text.replace(/\s/g, ' ')).toBe('1 200 €')
    await submitAnswer(c.d, c.code, c.b1, '300')
    expect(await wrong()).toMatchObject({ n: 2, teamId: c.teamB })
    expect(await submitAnswer(c.d, c.code, c.a1, '600')).toBe('won')
    expect((await wrong())?.n).toBe(2)
  })
  it('test : l’équipe qui a la main propose un prix, en resserrant après chaque verdict', async () => {
    expect(await simulateTurnGuess(c.d, c.code, () => 0)).toBe('recorded') // 300 (moitié du total) : c'est plus
    let t = await turn()
    expect(t.history).toEqual([{ teamId: c.teamA, value: 300, verdict: 'plus' }])
    expect(t.teamId).toBe(c.teamB)
    expect(await simulateTurnGuess(c.d, c.code, () => 1)).toBe('recorded') // 900 : c'est moins
    expect(await simulateTurnGuess(c.d, c.code, () => 0.5)).toBe('won') // entre 301 et 899 : 600
    t = await turn()
    expect(t.history.map((h) => h.value)).toEqual([300, 900, 600])
  })
  it('deux propositions concurrentes de la même équipe : une seule comptée', async () => {
    const r = await Promise.all([submitAnswer(c.d, c.code, c.a1, '100'), submitAnswer(c.d, c.code, c.a2, '200')])
    expect(r.filter((x) => x === 'recorded')).toHaveLength(1)
    expect(r.filter((x) => x === 'too_late')).toHaveLength(1)
    const t = await turn()
    expect(t.history).toHaveLength(1)
    expect(t.teamId).toBe(c.teamB)
    const g = (await c.store.getGameByCode(c.code))!
    expect(g.state.round?.turn?.n).toBe(1)
  })

  it('équipe sans la main : not_your_turn, rien ne change', async () => {
    const before = (await c.store.getGameByCode(c.code))!.version
    expect(await submitAnswer(c.d, c.code, c.b1, '100')).toBe('not_your_turn')
    expect((await c.store.getGameByCode(c.code))!.version).toBe(before)
    expect((await turn()).history).toEqual([])
  })

  it('proposition fausse : verdict dans l’historique, la main passe', async () => {
    expect(await submitAnswer(c.d, c.code, c.a1, '1 000')).toBe('recorded')
    const t = await turn()
    expect(t.history).toEqual([{ teamId: c.teamA, value: 1000, verdict: 'moins' }])
    expect(t.teamId).toBe(c.teamB)
  })

  it('prix invalide : ValidationError', async () => {
    await expect(submitAnswer(c.d, c.code, c.a1, 'abc')).rejects.toThrow('Prix invalide')
  })

  it('exacte : won, un seul événement de score, manche fermée', async () => {
    expect(await submitAnswer(c.d, c.code, c.a1, '600')).toBe('won')
    const g = (await c.store.getGameByCode(c.code))!
    const ev = (await c.store.listScoreEvents(g.id)).filter((e) => e.reason === 'round')
    expect(ev).toHaveLength(1)
    expect(ev[0]).toMatchObject({ teamId: c.teamA, points: 3, roundKey: itemId })
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.current?.round?.status).toBe('closed')
    expect(snap.current?.round?.turn?.teamId).toBeNull()
    expect(await submitAnswer(c.d, c.code, c.b1, '600')).toBe('closed')
    // prev puis next : aucun point en double, historique conservé
    await hostAction(c.d, c.code, { type: 'prev' })
    await hostAction(c.d, c.code, { type: 'next' })
    expect((await getPublicSnapshot(c.d, c.code)).current?.round?.status).toBe('closed')
    expect((await c.store.listScoreEvents(g.id)).filter((e) => e.reason === 'round')).toHaveLength(1)
    expect((await c.store.getGameByCode(c.code))!.state.guesses?.[itemId]).toHaveLength(1)
  })

  it('personne n’a trouvé : bonus à l’équipe la plus proche à la révélation, une seule fois', async () => {
    await submitAnswer(c.d, c.code, c.a1, '590') // à 10 € de 600 : moins de 5 %
    await submitAnswer(c.d, c.code, c.b1, '400')
    const g = (await c.store.getGameByCode(c.code))!
    const bonus = async () => (await c.store.listScoreEvents(g.id)).filter((e) => e.reason === 'bonus')
    expect(await bonus()).toEqual([])
    await hostAction(c.d, c.code, { type: 'next' }) // révélation du total
    expect(await bonus()).toEqual([expect.objectContaining({ teamId: c.teamA, points: 1, roundKey: itemId })])
    await hostAction(c.d, c.code, { type: 'next' })
    await hostAction(c.d, c.code, { type: 'prev' })
    await hostAction(c.d, c.code, { type: 'prev' })
    await hostAction(c.d, c.code, { type: 'next' })
    expect(await bonus()).toHaveLength(1)
  })
  it('prix exact : pas de bonus de proximité', async () => {
    await submitAnswer(c.d, c.code, c.a1, '598')
    expect(await submitAnswer(c.d, c.code, c.b1, '600')).toBe('won')
    await hostAction(c.d, c.code, { type: 'next' })
    const g = (await c.store.getGameByCode(c.code))!
    expect((await c.store.listScoreEvents(g.id)).filter((e) => e.reason === 'bonus')).toEqual([])
  })
  it('après l’échéance : too_late, le tour passe', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 61_000)
    expect(await submitAnswer(c.d, c.code, c.a1, '100')).toBe('too_late')
    const g = (await c.store.getGameByCode(c.code))!
    expect(g.state.round?.turn?.n).toBe(1)
    expect(g.state.guesses).toBeUndefined()
  })

  it('tickGame : false avant l’échéance, true une seule fois après', async () => {
    const v = (await c.store.getGameByCode(c.code))!.version
    expect(await tickGame(c.d, c.code)).toBe(false)
    expect((await c.store.getGameByCode(c.code))!.version).toBe(v)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 61_000)
    expect(await tickGame(c.d, c.code)).toBe(true)
    expect(await tickGame(c.d, c.code)).toBe(false)
    expect((await c.store.getGameByCode(c.code))!.state.round?.turn?.n).toBe(1)
  })

  it('acceptAttempt ignoré pour une manche tour par tour', async () => {
    await submitAnswer(c.d, c.code, c.a1, '700')
    const g = (await c.store.getGameByCode(c.code))!
    const [a] = await c.store.listAttempts(g.id, itemId, 10)
    await hostAction(c.d, c.code, { type: 'acceptAttempt', attemptId: a.id })
    expect(await c.store.listWins(g.id)).toEqual([])
    expect((await c.store.getGameByCode(c.code))!.state.round?.status).toBe('open')
  })

  it('claimWin en échec après exacte : la manche reste fermée après prev/next', async () => {
    vi.spyOn(c.store, 'claimWin').mockRejectedValue(new Error('boom'))
    await expect(submitAnswer(c.d, c.code, c.a1, '600')).rejects.toThrow('boom')
    await hostAction(c.d, c.code, { type: 'prev' })
    await hostAction(c.d, c.code, { type: 'next' })
    const g = (await c.store.getGameByCode(c.code))!
    expect(g.state.round?.status).toBe('closed')
    expect(g.state.guesses?.[itemId]).toHaveLength(1)
  })

  it('tentatives pour la télécommande', async () => {
    await submitAnswer(c.d, c.code, c.a1, '700')
    await submitAnswer(c.d, c.code, c.b1, '600')
    const g = (await c.store.getGameByCode(c.code))!
    const at = await c.store.listAttempts(g.id, itemId, 10)
    expect(at.map((a) => a.accepted).sort()).toEqual([false, true])
  })
})
