import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryGameStore } from '@/server/memory-store'
import { RecordingBroadcaster } from '@/server/broadcaster'
import { createGame, getHostSnapshot, getPublicSnapshot, hostAction, type Deps } from '@/server/game-service'
import type { QuizItemRow } from '@/server/store'

const quizId = crypto.randomUUID()
const itemId = crypto.randomUUID()
const facesId = crypto.randomUUID()
const items: QuizItemRow[] = [
  {
    id: itemId, position: 0, kind: 'question', label: null,
    question: { id: crypto.randomUUID(), format: 'duel', points: 4, content: { variant: 'orthographe', lives: 2, words: ['SECRETUN', 'SECRETDEUX', 'SECRETTROIS', 'SECRETQUATRE', 'SECRETCINQ'] } },
  },
  {
    id: facesId, position: 1, kind: 'question', label: null,
    question: {
      id: crypto.randomUUID(), format: 'duel', points: 2,
      content: { variant: 'visages', lives: 1, seconds: 20, faces: [0, 1, 2, 3].map((i) => ({ name: `VISAGE${i}`, image: `i${i}.jpg` })) },
    },
  },
]

let d: Deps
let store: MemoryGameStore
let code: string
let teamA: string
let teamB: string
let gameId: string

beforeEach(async () => {
  store = new MemoryGameStore()
  store.seedQuiz(quizId, items)
  d = { store, broadcaster: new RecordingBroadcaster() }
  ;({ code } = await createGame(d, { quizId, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] }))
  const g = (await store.getGameByCode(code))!
  gameId = g.id
  ;[teamA, teamB] = (await store.listTeams(g.id)).map((t) => t.id)
  await hostAction(d, code, { type: 'start' })
  await hostAction(d, code, { type: 'next' }) // étape 1 : duel ouvert
})

const state = async () => (await store.getGameByCode(code))!.state
const hist = async () => (await state()).duels?.[itemId] ?? []
const judge = (ok: boolean, expected: number, face?: number) =>
  hostAction(d, code, { type: 'duelJudge', ok, expected, ...(face !== undefined ? { face } : {}) })
const roundEvents = async () => (await store.listScoreEvents(gameId)).filter((e) => e.reason === 'round')

describe('service duel', () => {
  it('un jugement est enregistré', async () => {
    await judge(true, 0)
    expect(await hist()).toEqual([{ ok: true }])
  })
  it('expected périmé : ignoré, sans écriture', async () => {
    await judge(true, 0)
    const v = (await store.getGameByCode(code))!.version
    await judge(false, 0)
    expect(await hist()).toHaveLength(1)
    expect((await store.getGameByCode(code))!.version).toBe(v)
  })
  it('deux ✅ simultanés avec le même expected : un seul jugement', async () => {
    await Promise.all([judge(true, 0), judge(true, 0)])
    expect(await hist()).toHaveLength(1)
  })
  it('victoire : un seul événement de score, manche fermée, prev/next sans doublon', async () => {
    // départ équipe A (index 0), 2 vies : A rate deux fois (B joue entre les deux)
    await judge(false, 0) // A -1
    await judge(true, 1) // B ok
    await judge(false, 2) // A -1 -> éliminée
    const ev = await roundEvents()
    expect(ev).toHaveLength(1)
    expect(ev[0]).toMatchObject({ teamId: teamB, points: 4, roundKey: itemId })
    const snap = await getPublicSnapshot(d, code)
    expect(snap.current?.round?.status).toBe('closed')
    expect(snap.current?.round?.duel?.winnerTeamId).toBe(teamB)
    await judge(true, 3) // refusé
    expect(await hist()).toHaveLength(3)
    await hostAction(d, code, { type: 'next' })
    await hostAction(d, code, { type: 'prev' })
    await hostAction(d, code, { type: 'prev' })
    await hostAction(d, code, { type: 'next' })
    expect((await getPublicSnapshot(d, code)).current?.round?.status).toBe('closed')
    expect(await roundEvents()).toHaveLength(1)
    expect(await hist()).toHaveLength(3)
  })
  it('annulation restaure l’état précédent, refusée après une victoire', async () => {
    await judge(false, 0)
    const before = (await getPublicSnapshot(d, code)).current!.round!.duel
    await judge(true, 1)
    await hostAction(d, code, { type: 'duelUndo', expected: 2 })
    expect(await hist()).toHaveLength(1)
    expect((await getPublicSnapshot(d, code)).current!.round!.duel).toEqual(before)
    await hostAction(d, code, { type: 'duelUndo', expected: 0 }) // périmé
    expect(await hist()).toHaveLength(1)
    await judge(true, 1)
    await judge(false, 2) // A -1
    await judge(true, 3)
    await judge(false, 4) // A éliminée : B gagne
    const s = await getPublicSnapshot(d, code)
    expect(s.current?.round?.duel?.winnerTeamId).not.toBeNull()
    const n = (await hist()).length
    await hostAction(d, code, { type: 'duelUndo', expected: n })
    expect(await hist()).toHaveLength(n)
  })
  it('annuler un historique vide : ignoré', async () => {
    await hostAction(d, code, { type: 'duelUndo', expected: 0 })
    expect(await hist()).toEqual([])
  })
  it('instantané public sans item courant, celui de l’animateur le contient', async () => {
    const pub = JSON.stringify(await getPublicSnapshot(d, code))
    expect(pub).not.toContain('SECRET')
    const host = await getHostSnapshot(d, code)
    expect(host.duel).toEqual({ prompt: 'SECRETUN', expected: 0 })
    await judge(true, 0)
    const pub2 = await getPublicSnapshot(d, code)
    expect(pub2.current?.round?.duel?.last).toEqual({ teamId: teamA, ok: true, text: 'SECRETUN' })
    expect(JSON.stringify(pub2)).not.toContain('SECRETDEUX')
    expect((await getHostSnapshot(d, code)).duel).toEqual({ prompt: 'SECRETDEUX', expected: 1 })
  })
  it('hors duel : host.duel est null', async () => {
    await hostAction(d, code, { type: 'prev' })
    expect((await getHostSnapshot(d, code)).duel).toBeNull()
  })
  it('stepStartedAt exposé', async () => {
    const snap = await getPublicSnapshot(d, code)
    expect(typeof snap.current?.stepStartedAt).toBe('number')
  })
  it('visages : jugement avec index, cité révélé, ❌ = Raté', async () => {
    await hostAction(d, code, { type: 'next' }) // résultat
    await hostAction(d, code, { type: 'next' }) // item 2, step 0
    await hostAction(d, code, { type: 'next' }) // 1
    await hostAction(d, code, { type: 'next' }) // 2 : jeu
    const f = (await getHostSnapshot(d, code)).duel!
    expect(f.prompt).toBeNull()
    expect(f.faces).toHaveLength(4)
    const key = facesId
    await hostAction(d, code, { type: 'duelJudge', ok: true, expected: 0, face: 2 })
    await hostAction(d, code, { type: 'duelJudge', ok: true, expected: 1, face: 2 }) // déjà cité
    expect((await state()).duels?.[key]).toHaveLength(1)
    const pub = (await getPublicSnapshot(d, code)).current!.round!.duel!
    expect(pub.cited).toEqual([{ index: 2, name: 'VISAGE2', image: 'i2.jpg' }])
    expect(JSON.stringify(pub)).not.toContain('VISAGE3')
    await hostAction(d, code, { type: 'duelJudge', ok: false, expected: 1 })
    expect((await getPublicSnapshot(d, code)).current!.round!.duel!.last).toEqual({ teamId: teamA, ok: false, text: 'Raté' })
    expect((await getPublicSnapshot(d, code)).current!.round!.duel!.winnerTeamId).toBe(teamB) // départ décalé : B joue le 2e élément
    expect((await roundEvents())).toHaveLength(1)
  })
})
