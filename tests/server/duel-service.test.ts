import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryGameStore } from '@/server/memory-store'
import { RecordingBroadcaster } from '@/server/broadcaster'
import { createGame, getHostSnapshot, getPublicSnapshot, hostAction, joinGame, submitAnswer, type Deps } from '@/server/game-service'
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
    expect(host.duel).toEqual({ kind: 'list', prompt: 'SECRETUN', expected: 0, played: [], hint: null, upcoming: ['SECRETDEUX', 'SECRETTROIS', 'SECRETQUATRE'], words: 5 })
    await judge(true, 0)
    const pub2 = await getPublicSnapshot(d, code)
    expect(pub2.current?.round?.duel?.last).toEqual({ teamId: teamA, ok: true, text: 'SECRETUN' })
    expect(JSON.stringify(pub2)).not.toContain('SECRETDEUX')
    expect((await getHostSnapshot(d, code)).duel).toMatchObject({ kind: 'list', prompt: 'SECRETDEUX', expected: 1, played: [{ text: 'SECRETUN', teamId: teamA, ok: true }] })
    await judge(false, 1) // B se trompe
    expect((await getPublicSnapshot(d, code)).current?.round?.duel?.log).toEqual([
      { text: 'SECRETUN', teamId: teamA, ok: true },
      { text: 'SECRETDEUX', teamId: teamB, ok: false },
    ])
    expect((await getHostSnapshot(d, code)).duel?.played).toEqual([
      { text: 'SECRETUN', teamId: teamA, ok: true },
      { text: 'SECRETDEUX', teamId: teamB, ok: false },
    ])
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
    expect(pub.cited).toEqual([{ index: 2, name: 'VISAGE2', image: 'i2.jpg', teamId: teamB }])
    expect(pub.missed).toBeUndefined()
    expect(JSON.stringify(pub)).not.toContain('VISAGE3')
    await hostAction(d, code, { type: 'duelJudge', ok: false, expected: 1 })
    expect((await getPublicSnapshot(d, code)).current!.round!.duel!.last).toEqual({ teamId: teamA, ok: false, text: 'Raté' })
    expect((await getPublicSnapshot(d, code)).current!.round!.duel!.winnerTeamId).toBe(teamB) // départ décalé : B joue le 2e élément
    // Duel fini : les visages manqués sont révélés (toute la grille sur la télé).
    expect((await getPublicSnapshot(d, code)).current!.round!.duel!.missed?.map((m) => m.name)).toEqual(['VISAGE0', 'VISAGE1', 'VISAGE3'])
    expect((await roundEvents())).toHaveLength(1)
  })
  it('visages : nextFrom passe la mémorisation une seule fois', async () => {
    for (let i = 0; i < 3; i++) await hostAction(d, code, { type: 'next' }) // visages, mémorisation (étape 1)
    const at = await state()
    expect(at.step).toBe(1)
    await hostAction(d, code, { type: 'nextFrom', index: at.index, step: 1 })
    expect(await state()).toMatchObject({ index: at.index, step: 2 })
    const v = (await store.getGameByCode(code))!.version
    await hostAction(d, code, { type: 'nextFrom', index: at.index, step: 1 }) // deuxième envoi : ignoré
    expect(await state()).toMatchObject({ index: at.index, step: 2 })
    expect((await store.getGameByCode(code))!.version).toBe(v)
  })
  it('goTo fresh : le duel repart de zéro', async () => {
    await judge(false, 0)
    await judge(false, 1) // A puis B perdent une vie
    await hostAction(d, code, { type: 'next' }) // résultat : points comptés
    await hostAction(d, code, { type: 'goTo', index: 0, end: 0, fresh: true })
    expect(await hist()).toEqual([])
    expect((await state()).scored ?? []).not.toContain(itemId)
    await hostAction(d, code, { type: 'next' })
    expect((await getPublicSnapshot(d, code)).current!.round!.status).toBe('open')
    expect((await getHostSnapshot(d, code)).furthest).toBe(0)
  })
  it('visages : « Annuler » sur la ligne du dernier visage validé le dé-grise', async () => {
    for (let i = 0; i < 4; i++) await hostAction(d, code, { type: 'next' }) // jeu des visages
    expect((await getHostSnapshot(d, code)).duel?.lastFace).toBeNull()
    await hostAction(d, code, { type: 'duelJudge', ok: true, expected: 0, face: 1 })
    await hostAction(d, code, { type: 'duelJudge', ok: true, expected: 1, face: 3 })
    expect((await getHostSnapshot(d, code)).duel?.lastFace).toBe(3)
    await hostAction(d, code, { type: 'duelUndo', expected: 2 })
    const host = (await getHostSnapshot(d, code)).duel!
    expect(host.lastFace).toBe(1)
    expect(host.faces?.find((f) => f.index === 3)?.cited).toBe(false)
    expect((await getPublicSnapshot(d, code)).current!.round!.duel!.cited.map((c) => c.index)).toEqual([1])
  })
})

describe('service duel — calcul mental (course)', () => {
  const calcId = crypto.randomUUID()
  let rd: Deps
  let rcode: string
  let ta: string
  let tb: string
  beforeEach(async () => {
    const s = new MemoryGameStore()
    const qid = crypto.randomUUID()
    s.seedQuiz(qid, [{
      id: calcId, position: 0, kind: 'question', label: null,
      question: { id: crypto.randomUUID(), format: 'duel', points: 3, content: { variant: 'calcul', lives: 2, calcs: [{ q: '12 × 7 + 5', a: '89' }, { q: '9 × 9', a: '81' }, { q: '6 × 7', a: '42' }] } },
    }])
    rd = { store: s, broadcaster: new RecordingBroadcaster() }
    ;({ code: rcode } = await createGame(rd, { quizId: qid, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] }))
    ;[ta, tb] = (await s.listTeams((await s.getGameByCode(rcode))!.id)).map((t) => t.id)
    await hostAction(rd, rcode, { type: 'start' })
    await hostAction(rd, rcode, { type: 'next' })
  })
  const duelView = async () => (await getPublicSnapshot(rd, rcode)).current?.round?.duel

  it('le calcul s’affiche sans résultat ; l’animateur voit la réponse', async () => {
    expect(await duelView()).toMatchObject({ current: '12 × 7 + 5', log: [], turnTeamId: null })
    const pub = JSON.stringify((await getPublicSnapshot(rd, rcode)).current)
    expect(pub).not.toContain('= 89')
    expect(pub).not.toContain('"89"')
    expect((await getHostSnapshot(rd, rcode)).duel).toMatchObject({ kind: 'race', prompt: '12 × 7 + 5 → 89' })
  })
  it('B trouve : un point pour B, le calcul reste dans l’historique, le suivant s’affiche', async () => {
    await hostAction(rd, rcode, { type: 'duelJudge', ok: true, teamId: tb, expected: 0 })
    const v = await duelView()
    expect(v?.teams.map((t) => [t.teamId === tb ? 'b' : 'a', t.found])).toEqual([['a', 0], ['b', 1]])
    expect(v?.log).toEqual([{ text: '12 × 7 + 5 = 89', teamId: tb }])
    expect(v?.current).toBe('9 × 9')
  })
  it('personne : aucun point ; puis B deux fois, calculs épuisés : B, en tête, remporte le duel', async () => {
    await hostAction(rd, rcode, { type: 'duelJudge', ok: false, expected: 0 })
    expect((await duelView())?.log).toEqual([{ text: '12 × 7 + 5 = 89', teamId: null }])
    await hostAction(rd, rcode, { type: 'duelJudge', ok: true, teamId: tb, expected: 1 })
    await hostAction(rd, rcode, { type: 'duelJudge', ok: true, teamId: tb, expected: 2 })
    const v = await duelView()
    expect(v?.winnerTeamId).toBe(tb)
    expect(v?.current).toBeNull()
  })
  it('calculs épuisés à égalité : l’animateur ajoute un calcul décisif, puis le premier qui trouve gagne', async () => {
    await hostAction(rd, rcode, { type: 'duelJudge', ok: true, teamId: ta, expected: 0 })
    await hostAction(rd, rcode, { type: 'duelJudge', ok: true, teamId: tb, expected: 1 })
    await hostAction(rd, rcode, { type: 'duelJudge', ok: false, expected: 2 })
    let v = await duelView()
    expect(v?.exhausted).toBe(true)
    expect(v?.winnerTeamId).toBeNull()
    expect((await getHostSnapshot(rd, rcode)).duel?.words).toBe(3)
    await hostAction(rd, rcode, { type: 'duelAddWords', expected: 3, words: 3 })
    v = await duelView()
    expect(v?.exhausted).toBe(false)
    expect(v?.current).toMatch(/\d/)
    await hostAction(rd, rcode, { type: 'duelJudge', ok: true, teamId: tb, expected: 3 })
    expect((await duelView())?.winnerTeamId).toBe(tb)
  })
})

describe('service duel — calcul mental sur les téléphones', () => {
  let s: MemoryGameStore
  let b: RecordingBroadcaster
  let pd: Deps
  let pcode: string
  let teams: string[]
  let tokens: string[]
  beforeEach(async () => {
    s = new MemoryGameStore()
    b = new RecordingBroadcaster()
    const qid = crypto.randomUUID()
    const calcs = [['12 × 7 + 5', '89'], ['79 × 49', '3 871'], ['6 × 7', '42'], ['9 × 9', '81'], ['7 × 8', '56'], ['6 × 6', '36'], ['8 × 9', '72']].map(([q, a]) => ({ q, a }))
    s.seedQuiz(qid, [{ id: crypto.randomUUID(), position: 0, kind: 'question', label: null, question: { id: crypto.randomUUID(), format: 'duel', points: 3, content: { variant: 'calcul', lives: 4, calcs } } }])
    pd = { store: s, broadcaster: b }
    ;({ code: pcode } = await createGame(pd, { quizId: qid, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] }))
    teams = (await s.listTeams((await s.getGameByCode(pcode))!.id)).map((t) => t.id)
    tokens = []
    for (const [i, nickname] of ['Léo', 'Zoé'].entries()) {
      const j = await joinGame(pd, pcode, { nickname })
      await hostAction(pd, pcode, { type: 'assignPlayer', playerId: j.playerId, teamId: teams[i] })
      tokens.push(j.token)
    }
    await hostAction(pd, pcode, { type: 'start' })
    await hostAction(pd, pcode, { type: 'next' })
  })
  const view = async () => (await getPublicSnapshot(pd, pcode)).current!.round!.duel!
  const phones = (on: boolean) => hostAction(pd, pcode, { type: 'calcPhones', on })

  it('coupé par défaut : les téléphones ne répondent pas', async () => {
    expect((await view()).phones).toBe(false)
    expect(await submitAnswer(pd, pcode, tokens[0], '89', 0)).toBe('closed')
    expect((await view()).n).toBe(0)
  })
  it('activé : la première bonne réponse marque et passe au calcul suivant', async () => {
    await phones(true)
    expect((await view()).phones).toBe(true)
    expect(await submitAnswer(pd, pcode, tokens[1], '88', 0)).toBe('wrong')
    expect((await view()).n).toBe(0)
    expect(await submitAnswer(pd, pcode, tokens[1], ' 89 ', 0)).toBe('won')
    const v = await view()
    expect(v.log).toEqual([{ text: '12 × 7 + 5 = 89', teamId: teams[1] }])
    expect(v.last?.player?.avatar).toBeTruthy()
    expect(v.current).toBe('79 × 49')
    // Nombre à quatre chiffres : avec ou sans espace.
    expect(await submitAnswer(pd, pcode, tokens[0], '3871', 1)).toBe('won')
  })
  it('deux bonnes réponses en même temps : un seul point', async () => {
    await phones(true)
    const r = await Promise.all(tokens.map((t) => submitAnswer(pd, pcode, t, '89', 0)))
    expect([...r].sort()).toEqual(['too_late', 'won'])
    expect((await view()).n).toBe(1)
  })
  it('réponse au calcul précédent : trop tard, jamais comptée pour le suivant', async () => {
    await phones(true)
    await hostAction(pd, pcode, { type: 'duelJudge', ok: false, expected: 0 })
    expect(await submitAnswer(pd, pcode, tokens[0], '3871', 0)).toBe('too_late')
    expect((await view()).n).toBe(1)
  })
  it('quatrième bonne réponse : le duel est gagné et les points tombent, une seule fois', async () => {
    await phones(true)
    for (const [i, a] of ['89', '3 871', '42', '81'].entries()) expect(await submitAnswer(pd, pcode, tokens[0], a, i)).toBe('won')
    const snap = await getPublicSnapshot(pd, pcode)
    expect(snap.current!.round).toMatchObject({ status: 'closed', winner: { teamId: teams[0] } })
    expect(snap.teams.map((t) => t.score)).toEqual([3, 0])
    expect(await submitAnswer(pd, pcode, tokens[1], '56', 4)).toBe('closed')
  })
  it('l’animateur voit les essais, mais « Valider » ne ferme pas le duel ; il peut toujours annuler', async () => {
    await phones(true)
    await submitAnswer(pd, pcode, tokens[0], '12', 0)
    const [a] = (await getHostSnapshot(pd, pcode)).attempts
    expect(a).toMatchObject({ text: '12', nickname: 'Léo', accepted: false })
    await hostAction(pd, pcode, { type: 'acceptAttempt', attemptId: a.id })
    expect((await getPublicSnapshot(pd, pcode)).current!.round!.status).toBe('open')
    await submitAnswer(pd, pcode, tokens[0], '89', 0)
    await hostAction(pd, pcode, { type: 'duelUndo', expected: 1 })
    expect((await view()).current).toBe('12 × 7 + 5')
  })
  it('coupé en cours de route : retour à l’oral', async () => {
    await phones(true)
    await phones(false)
    expect(await submitAnswer(pd, pcode, tokens[0], '89', 0)).toBe('closed')
  })
})

describe('service duel — chrono de 10 s', () => {
  const timer = async () => (await getPublicSnapshot(d, code)).current?.round?.duel?.timer ?? null
  it('l’animateur lance le chrono : l’écran reçoit l’échéance (10 s)', async () => {
    const before = Date.now()
    await hostAction(d, code, { type: 'duelTimer', expected: 0, on: true })
    const t = await timer()
    expect(t).not.toBeNull()
    expect(t! - before).toBeGreaterThanOrEqual(10_000)
    expect(t! - before).toBeLessThan(11_000)
  })
  it('un jugement arrête le chrono', async () => {
    await hostAction(d, code, { type: 'duelTimer', expected: 0, on: true })
    await judge(true, 0)
    expect(await timer()).toBeNull()
  })
  it('« réponse donnée à temps » : l’animateur arrête le chrono sans juger', async () => {
    await hostAction(d, code, { type: 'duelTimer', expected: 0, on: true })
    await hostAction(d, code, { type: 'duelTimer', expected: 0, on: false })
    expect(await timer()).toBeNull()
    expect(await hist()).toEqual([])
  })
  it('expected périmé : chrono ignoré', async () => {
    await judge(true, 0)
    await hostAction(d, code, { type: 'duelTimer', expected: 0, on: true })
    expect(await timer()).toBeNull()
  })
  it('annuler le dernier jugement ne relance pas un ancien chrono', async () => {
    await hostAction(d, code, { type: 'duelTimer', expected: 0, on: true })
    await judge(true, 0)
    await hostAction(d, code, { type: 'duelUndo', expected: 1 })
    expect(await timer()).toBeNull()
  })
})
