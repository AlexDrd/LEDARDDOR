import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryGameStore } from '@/server/memory-store'
import { RecordingBroadcaster, gameTopic, hostTopic } from '@/server/broadcaster'
import {
  createGame, getHostSnapshot, getPlayerSnapshot, getPublicSnapshot, hostAction, joinGame, submitAnswer,
  type Deps,
} from '@/server/game-service'
import { deriveSwappedNames, type SwapFaceContent } from '@/formats/swap-face/definition'
import type { QuizItemRow } from '@/server/store'

const quizId = crypto.randomUUID()
const ids = { title: crypto.randomUUID(), q1: crypto.randomUUID(), scores: crypto.randomUUID(), q2: crypto.randomUUID() }
const qids = { q1: crypto.randomUUID(), q2: crypto.randomUUID() }

function content(a: [string, string], b: [string, string]): SwapFaceContent {
  return {
    personA: { first: a[0], last: a[1] }, personB: { first: b[0], last: b[1] },
    swappedNames: deriveSwappedNames({ first: a[0], last: a[1] }, { first: b[0], last: b[1] }),
    swapImages: ['swap/one.jpg'], originalImages: ['orig/a.jpg', 'orig/b.jpg'],
  }
}
const items: QuizItemRow[] = [
  { id: ids.title, position: 0, kind: 'title', label: 'Bienvenue', question: null },
  { id: ids.q1, position: 1, kind: 'question', label: null, question: { id: qids.q1, format: 'swap-face', points: 1, content: content(['Lionel', 'Messi'], ['Vladimir', 'Putin']) } },
  { id: ids.scores, position: 2, kind: 'scores', label: null, question: null },
  { id: ids.q2, position: 3, kind: 'question', label: 'Dernière', question: { id: qids.q2, format: 'swap-face', points: 1, content: content(['Elon', 'Musk'], ['Emmanuel', 'Macron']) } },
]
const ANSWER = 'Lionel PUTIN'

interface Ctx { d: Deps; b: RecordingBroadcaster; store: MemoryGameStore; code: string; teamA: string; teamB: string; a1: string; a2: string; b1: string }
let c: Ctx


/** Rejoint puis est placé par l'animateur (les joueurs arrivent sans équipe). */
async function joinTo(d: Deps, code: string, nickname: string, teamId: string) {
  const r = await joinGame(d, code, { nickname })
  await hostAction(d, code, { type: 'assignPlayer', playerId: r.playerId, teamId })
  return r
}

async function setup(quiz: QuizItemRow[] = items): Promise<Ctx> {
  const store = new MemoryGameStore()
  store.seedQuiz(quizId, quiz)
  const b = new RecordingBroadcaster()
  const d: Deps = { store, broadcaster: b }
  const { code } = await createGame(d, { quizId, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] })
  const g = (await store.getGameByCode(code))!
  const [ta, tb] = await store.listTeams(g.id)
  const a1 = await joinTo(d, code, 'a1', ta.id)
  const a2 = await joinTo(d, code, 'a2', ta.id)
  const b1 = await joinTo(d, code, 'b1', tb.id)
  return { d, b, store, code, teamA: ta.id, teamB: tb.id, a1: a1.token, a2: a2.token, b1: b1.token }
}
const act = (t: Parameters<typeof hostAction>[2]) => hostAction(c.d, c.code, t)
const toQ1 = async () => { await act({ type: 'start' }); await act({ type: 'next' }) } // title -> q1 step 0

beforeEach(async () => { c = await setup() })

describe('game-service', () => {
  it('crée une partie avec un code de 4 lettres', () => {
    expect(c.code).toMatch(/^[A-Z]{4}$/)
  })

  it('refuse 1 ou 5 équipes', async () => {
    const t = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `E${i}`, color: '#000' }))
    await expect(createGame(c.d, { quizId, teams: t(1) })).rejects.toThrow()
    await expect(createGame(c.d, { quizId, teams: t(5) })).rejects.toThrow()
  })

  it('rejoindre avec le même jeton garde le joueur et son équipe', async () => {
    const again = await joinGame(c.d, c.code, { nickname: 'autre', token: c.a1 })
    expect(again).toMatchObject({ token: c.a1, teamId: c.teamA })
    const g = (await c.store.getGameByCode(c.code))!
    expect(await c.store.listPlayers(g.id)).toHaveLength(3)
    await expect(joinGame(c.d, c.code, { nickname: '  ' })).rejects.toThrow()
  })

  it('un nouveau joueur arrive sans équipe et apparaît au milieu', async () => {
    const r = await joinGame(c.d, c.code, { nickname: 'Sheepeo' })
    expect(r.teamId).toBeNull()
    const pub = await getPublicSnapshot(c.d, c.code)
    expect(pub.unassigned).toEqual(['Sheepeo'])
    expect(pub.teams.flatMap((t) => t.nicknames)).not.toContain('Sheepeo')
    expect((await getPlayerSnapshot(c.d, c.code, r.token)).me.teamId).toBeNull()
    const host = await getHostSnapshot(c.d, c.code)
    expect(host.players.find((p) => p.nickname === 'Sheepeo')).toEqual({ id: r.playerId, nickname: 'Sheepeo', teamId: null })
  })

  it('l’animateur place, déplace puis retire un joueur au salon', async () => {
    const r = await joinGame(c.d, c.code, { nickname: 'Sheepeo' })
    await act({ type: 'assignPlayer', playerId: r.playerId, teamId: c.teamB })
    let pub = await getPublicSnapshot(c.d, c.code)
    expect(pub.unassigned).toEqual([])
    expect(pub.teams.find((t) => t.id === c.teamB)!.nicknames).toEqual(['b1', 'Sheepeo'])
    await act({ type: 'assignPlayer', playerId: r.playerId, teamId: c.teamA })
    expect((await getPlayerSnapshot(c.d, c.code, r.token)).me.teamId).toBe(c.teamA)
    await act({ type: 'assignPlayer', playerId: r.playerId, teamId: null })
    pub = await getPublicSnapshot(c.d, c.code)
    expect(pub.unassigned).toEqual(['Sheepeo'])
  })

  it('placer : joueur ou équipe inconnus refusés', async () => {
    const r = await joinGame(c.d, c.code, { nickname: 'x' })
    await expect(act({ type: 'assignPlayer', playerId: crypto.randomUUID(), teamId: c.teamA })).rejects.toThrow()
    await expect(act({ type: 'assignPlayer', playerId: r.playerId, teamId: crypto.randomUUID() })).rejects.toThrow()
  })

  it('répartir au hasard place tout le monde en équilibrant', async () => {
    for (const n of ['p1', 'p2', 'p3']) await joinGame(c.d, c.code, { nickname: n })
    await act({ type: 'autoAssign' })
    const pub = await getPublicSnapshot(c.d, c.code)
    expect(pub.unassigned).toEqual([])
    expect(pub.teams.map((t) => t.players).sort()).toEqual([3, 3])
  })

  it('le lancement place les joueurs restants ; ensuite on ne peut plus rejoindre', async () => {
    const r = await joinGame(c.d, c.code, { nickname: 'tard' })
    await act({ type: 'start' })
    expect((await getPlayerSnapshot(c.d, c.code, r.token)).me.teamId).not.toBeNull()
    await expect(joinGame(c.d, c.code, { nickname: 'trop tard' })).rejects.toThrow('déjà commencé')
    // un joueur déjà inscrit retrouve sa place
    expect((await joinGame(c.d, c.code, { nickname: 'b1', token: c.b1 })).teamId).toBe(c.teamB)
  })

  it('en jeu : on ne déplace pas un joueur placé', async () => {
    await toQ1()
    const g = (await c.store.getGameByCode(c.code))!
    const b1 = (await c.store.listPlayers(g.id)).find((p) => p.nickname === 'b1')!
    await act({ type: 'assignPlayer', playerId: b1.id, teamId: c.teamA })
    await act({ type: 'assignPlayer', playerId: b1.id, teamId: null })
    expect((await getPlayerSnapshot(c.d, c.code, c.b1)).me.teamId).toBe(c.teamB)
  })

  it('un joueur sans équipe ne peut pas répondre', async () => {
    const g = (await c.store.getGameByCode(c.code))!
    await toQ1()
    const a1 = (await c.store.listPlayers(g.id)).find((p) => p.nickname === 'a1')!
    await c.store.updatePlayerTeam(a1.id, null) // cas limite : arrivé pendant le lancement
    await expect(submitAnswer(c.d, c.code, c.a1, ANSWER)).rejects.toThrow('équipe')
  })

  it('l’animateur renomme une équipe et change sa couleur', async () => {
    await act({ type: 'updateTeam', teamId: c.teamA, name: '  Les Rubis  ', color: '#c2253b' })
    const t = (await getPublicSnapshot(c.d, c.code)).teams.find((x) => x.id === c.teamA)!
    expect(t).toMatchObject({ name: 'Les Rubis', color: '#C2253B' })
    await act({ type: 'updateTeam', teamId: c.teamA, color: '#2457C5' })
    expect((await getPublicSnapshot(c.d, c.code)).teams.find((x) => x.id === c.teamA)).toMatchObject({ name: 'Les Rubis', color: '#2457C5' })
  })

  it('changer une équipe : valeurs invalides refusées', async () => {
    await expect(act({ type: 'updateTeam', teamId: crypto.randomUUID(), name: 'X' })).rejects.toThrow()
    await expect(act({ type: 'updateTeam', teamId: c.teamA, name: '   ' })).rejects.toThrow()
    await expect(act({ type: 'updateTeam', teamId: c.teamA, color: 'rouge' })).rejects.toThrow()
  })

  it('getPlayerSnapshot après rechargement renvoie équipe et question courante', async () => {
    await toQ1()
    const snap = await getPlayerSnapshot(c.d, c.code, c.b1)
    expect(snap.me).toMatchObject({ nickname: 'b1', teamId: c.teamB })
    expect(snap.current?.itemId).toBe(ids.q1)
    expect(snap.current?.round?.status).toBe('open')
    await expect(getPlayerSnapshot(c.d, c.code, 'inconnu')).rejects.toThrow()
  })

  it('snapshot public étape 0 sans secret', async () => {
    await toQ1()
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.current?.view?.step).toBe(0)
    const json = JSON.stringify(snap)
    expect(json).not.toContain('PUTIN')
    expect(json).not.toContain('Messi')
    expect(json).not.toContain('originalImages')
    expect(json).toContain('swapImages')
  })

  it('mauvaise réponse → wrong, tentative visible côté animateur', async () => {
    await toQ1()
    const before = (await c.store.getGameByCode(c.code))!.version
    expect(await submitAnswer(c.d, c.code, c.a1, 'Zidane')).toBe('wrong')
    const host = await getHostSnapshot(c.d, c.code)
    expect(host.attempts).toHaveLength(1)
    expect(host.attempts[0]).toMatchObject({ text: 'Zidane', accepted: false })
    expect(host.host?.answer).toContain('PUTIN')
    expect((await c.store.getGameByCode(c.code))!.version).toBe(before)
    const msg = c.b.messages.find((m) => m.event === 'attempt')!
    expect(msg.topic).toBe(hostTopic(host.hostChannel))
  })

  it('30 mauvaises réponses d’affilée sont toutes acceptées sans blocage', async () => {
    await toQ1()
    for (let i = 0; i < 30; i++) expect(await submitAnswer(c.d, c.code, c.a1, `faux ${i}`)).toBe('wrong')
    const host = await getHostSnapshot(c.d, c.code)
    expect(host.attempts).toHaveLength(30)
    expect(host.current?.round?.status).toBe('open')
  })

  it('bonne réponse → won, +1 point, manche fermée, étape 1 affichée', async () => {
    await toQ1()
    expect(await submitAnswer(c.d, c.code, c.a1, ANSWER)).toBe('won')
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.teams.find((t) => t.id === c.teamA)!.score).toBe(1)
    expect(snap.teams.find((t) => t.id === c.teamB)!.score).toBe(0)
    expect(snap.current?.round).toEqual({ status: 'closed', winner: { teamId: c.teamA } })
    expect(snap.current?.step).toBe(1)
    expect(snap.current?.view?.data.swappedNames).toBeDefined()
  })

  it('20 bonnes réponses simultanées des deux équipes → un seul won, un seul point', async () => {
    await toQ1()
    const tokens = [c.a1, c.a2, c.b1]
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => submitAnswer(c.d, c.code, tokens[i % 3], ANSWER)))
    expect(results.filter((r) => r === 'won')).toHaveLength(1)
    expect(results.filter((r) => r === 'too_late' || r === 'closed')).toHaveLength(19)
    const g = (await c.store.getGameByCode(c.code))!
    const events = (await c.store.listScoreEvents(g.id)).filter((e) => e.reason === 'round')
    expect(events).toHaveLength(1)
    expect(events[0].points).toBe(1)
  })

  it('réponse après révélation manuelle → closed, pas de point', async () => {
    await toQ1()
    await act({ type: 'next' })
    expect(await submitAnswer(c.d, c.code, c.a1, ANSWER)).toBe('closed')
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.teams.every((t) => t.score === 0)).toBe(true)
    expect((await getHostSnapshot(c.d, c.code)).attempts).toHaveLength(0)
  })

  it('réponse après passage à la question suivante → closed', async () => {
    await toQ1()
    await act({ type: 'next' }); await act({ type: 'next' }); await act({ type: 'next' }) // étapes 1, 2 puis élément scores
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.current?.itemId).toBe(ids.scores)
    expect(await submitAnswer(c.d, c.code, c.a1, ANSWER)).toBe('closed')
  })

  it('prev sur q1 gagnée : manche fermée, gagnant conservé, pas de double point', async () => {
    await toQ1()
    await submitAnswer(c.d, c.code, c.a1, ANSWER)
    await act({ type: 'prev' })
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.current?.step).toBe(0)
    expect(snap.current?.round).toEqual({ status: 'closed', winner: { teamId: c.teamA } })
    expect(await submitAnswer(c.d, c.code, c.b1, ANSWER)).toBe('closed')
    expect(snap.teams.find((t) => t.id === c.teamA)!.score).toBe(1)
    const g = (await c.store.getGameByCode(c.code))!
    expect(await c.store.listScoreEvents(g.id)).toHaveLength(1)
  })

  it('scores affichés en pleine manche : réponse encore acceptée', async () => {
    await toQ1()
    await act({ type: 'toggleScores' })
    expect((await getPublicSnapshot(c.d, c.code)).overlay).toBe('scores')
    expect(await submitAnswer(c.d, c.code, c.b1, ANSWER)).toBe('won')
  })

  it('acceptAttempt d’une tentative refusée fait gagner son équipe', async () => {
    await toQ1()
    expect(await submitAnswer(c.d, c.code, c.b1, 'Lionel Zidane')).toBe('wrong')
    const [att] = (await getHostSnapshot(c.d, c.code)).attempts
    await act({ type: 'acceptAttempt', attemptId: att.id })
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.teams.find((t) => t.id === c.teamB)!.score).toBe(1)
    expect(snap.current?.round).toEqual({ status: 'closed', winner: { teamId: c.teamB } })
    const g = (await c.store.getGameByCode(c.code))!
    expect((await c.store.listWins(g.id))[0].source).toBe('host')
  })

  it('acceptAttempt quand la manche est déjà gagnée ne fait rien', async () => {
    await toQ1()
    await submitAnswer(c.d, c.code, c.b1, 'Lionel Zidane')
    const [att] = (await getHostSnapshot(c.d, c.code)).attempts
    await submitAnswer(c.d, c.code, c.a1, ANSWER)
    const g = (await c.store.getGameByCode(c.code))!
    const v = g.version
    await act({ type: 'acceptAttempt', attemptId: att.id })
    expect(await c.store.listScoreEvents(g.id)).toHaveLength(1)
    expect((await c.store.listWins(g.id))[0].teamId).toBe(c.teamA)
    expect((await c.store.getGameByCode(c.code))!.version).toBe(v)
  })

  it('10 joueurs qui rejoignent en même temps → 10 succès, 10 joueurs, aucune erreur', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => joinGame(c.d, c.code, { nickname: `p${i}` })),
    )
    expect(new Set(results.map((r) => r.token)).size).toBe(10)
    const g = (await c.store.getGameByCode(c.code))!
    expect(await c.store.listPlayers(g.id)).toHaveLength(13)
  })

  it('une victoire pendant une rafale d’arrivées est bien appliquée', async () => {
    await toQ1()
    // Retours de joueurs déjà inscrits (rechargements) pendant la victoire : plus d'arrivée en jeu.
    const joins = Array.from({ length: 10 }, (_, i) => joinGame(c.d, c.code, { nickname: `r${i}`, token: [c.a2, c.b1][i % 2] }))
    const [res] = await Promise.all([submitAnswer(c.d, c.code, c.a1, ANSWER), ...joins])
    expect(res).toBe('won')
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.current?.round?.status).toBe('closed')
    const g = (await c.store.getGameByCode(c.code))!
    expect(await c.store.listScoreEvents(g.id)).toHaveLength(1)
  })

  it('adjustScore bonus +1 et correction -1', async () => {
    await act({ type: 'adjustScore', teamId: c.teamA, points: 1, reason: 'bonus' })
    expect((await getPublicSnapshot(c.d, c.code)).teams.find((t) => t.id === c.teamA)!.score).toBe(1)
    await act({ type: 'adjustScore', teamId: c.teamA, points: -1, reason: 'correction' })
    expect((await getPublicSnapshot(c.d, c.code)).teams.find((t) => t.id === c.teamA)!.score).toBe(0)
  })

  it('chaque mutation diffuse un snapshot de version croissante', async () => {
    c.b.messages.length = 0
    await act({ type: 'start' })
    await act({ type: 'next' })
    await submitAnswer(c.d, c.code, c.a1, ANSWER)
    await act({ type: 'adjustScore', teamId: c.teamB, points: 1, reason: 'bonus' })
    await act({ type: 'toggleScores' })
    const snaps = c.b.messages.filter((m) => m.event === 'snapshot')
    expect(snaps).toHaveLength(5)
    expect(snaps.every((m) => m.topic === gameTopic(c.code))).toBe(true)
    const versions = snaps.map((m) => (m.payload as { version: number }).version)
    for (let i = 1; i < versions.length; i++) expect(versions[i]).toBeGreaterThan(versions[i - 1])
    expect(c.b.messages.filter((m) => m.event === 'changed')).toHaveLength(5)
  })

  it('end marque les questions jouées', async () => {
    await toQ1()
    await act({ type: 'end' })
    expect((await getPublicSnapshot(c.d, c.code)).phase).toBe('ended')
    const g = (await c.store.getGameByCode(c.code))!
    // q1 jouée ; q2 non
    const set = (c.store as unknown as { played: Map<string, Set<string>> }).played.get(g.id)!
    expect(set.has(qids.q1)).toBe(true)
    expect(set.has(qids.q2)).toBe(false)
  })

  it('close ferme la partie sans cérémonie ni question marquée jouée', async () => {
    await toQ1()
    await act({ type: 'close' })
    const snap = await getPublicSnapshot(c.d, c.code)
    expect(snap.phase).toBe('ended')
    expect(snap.closed).toBe(true)
    expect(snap.current).toBeNull()
    const g = (await c.store.getGameByCode(c.code))!
    expect((c.store as unknown as { played: Map<string, Set<string>> }).played.get(g.id)?.size ?? 0).toBe(0)
    expect((await c.store.listActiveGames()).some((x) => x.code === c.code)).toBe(false)
  })

  it('close au salon : plus personne ne peut rejoindre ; fermer deux fois ne change rien', async () => {
    await act({ type: 'close' })
    const v = (await c.store.getGameByCode(c.code))!.version
    await act({ type: 'close' })
    expect((await c.store.getGameByCode(c.code))!.version).toBe(v)
    await expect(joinGame(c.d, c.code, { nickname: 'Tardif' })).rejects.toThrow()
  })
})

describe('game-service — Drapeaux', () => {
  it('un pays voisin toléré à une faute près est refusé, le bon pays gagne', async () => {
    const store = new MemoryGameStore()
    const qz = crypto.randomUUID()
    store.seedQuiz(qz, [
      { id: crypto.randomUUID(), position: 0, kind: 'title', label: 'Drapeaux', question: null },
      {
        id: crypto.randomUUID(), position: 1, kind: 'question', label: null,
        question: { id: crypto.randomUUID(), format: 'drapeaux', points: 1, content: { countryCode: 'ie', country: 'Irlande', aliases: ['Eire'], flagImage: 'ie.png' } },
      },
    ])
    const d: Deps = { store, broadcaster: new RecordingBroadcaster() }
    const { code } = await createGame(d, { quizId: qz, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] })
    const g = (await store.getGameByCode(code))!
    const [ta] = await store.listTeams(g.id)
    const { token } = await joinTo(d, code, 'a1', ta.id)
    await hostAction(d, code, { type: 'start' })
    await hostAction(d, code, { type: 'next' })
    expect(await submitAnswer(d, code, token, 'Islande')).toBe('wrong')
    expect(await submitAnswer(d, code, token, 'Irland')).toBe('won')
  })
})

describe('réponses par équipe (comparaison)', () => {
  const cmpIds = { title: crypto.randomUUID(), q: crypto.randomUUID(), scores: crypto.randomUUID() }
  const it_ = (name: string, value: number) => ({ name, image: `${name}.jpg`, value, source: 'https://example.com/x' })
  const cmpItems: QuizItemRow[] = [
    { id: cmpIds.title, position: 0, kind: 'title', label: 'T', question: null },
    {
      id: cmpIds.q, position: 1, kind: 'question', label: null,
      question: {
        id: crypto.randomUUID(), format: 'comparaison', points: 3,
        content: {
          prompt: 'Le plus grand ?', direction: 'max', unit: 'm', seconds: 30,
          pairs: [{ a: it_('x', 10), b: it_('y', 5) }, { a: it_('z', 1), b: it_('w', 2) }],
        },
      },
    },
    { id: cmpIds.scores, position: 2, kind: 'scores', label: null, question: null },
  ]
  const T0 = new Date('2026-01-01T12:00:00Z').getTime()
  const score = async (team: string) => (await getPublicSnapshot(c.d, c.code)).teams.find((t) => t.id === team)!.score
  const attemptsOf = async (key: string) => { const g = (await c.store.getGameByCode(c.code))!; return c.store.listAttempts(g.id, key, 500) }

  beforeEach(async () => {
    vi.useFakeTimers(); vi.setSystemTime(T0)
    c = await setup(cmpItems)
    await act({ type: 'start' }); await act({ type: 'next' }) // intro (étape 0)
    await act({ type: 'next' }) // paire 0 ouverte
  })
  afterEach(() => { vi.useRealTimers() })

  it('garde la dernière réponse par équipe et rejette les valeurs invalides', async () => {
    expect(await submitAnswer(c.d, c.code, c.a1, 'B')).toBe('recorded')
    expect(await submitAnswer(c.d, c.code, c.a2, 'A')).toBe('recorded')
    expect((await getPlayerSnapshot(c.d, c.code, c.a1)).myTeamAnswer).toBe('A')
    await expect(submitAnswer(c.d, c.code, c.b1, 'C')).rejects.toThrow('Réponse invalide')
    expect(await attemptsOf(`${cmpIds.q}#0`)).toHaveLength(2)
  })

  it('télécommande : réponse et sources de la paire en cours uniquement', async () => {
    let h = (await getHostSnapshot(c.d, c.code)).host!
    expect(h.answer).toBe('Paire 1/2 : A — x 10 m / y 5 m')
    await act({ type: 'next' }); await act({ type: 'next' }) // paire 1 ouverte (étape 3)
    h = (await getHostSnapshot(c.d, c.code)).host!
    expect(h.answer).toBe('Paire 2/2 : B — z 1 m / w 2 m')
    expect(h.notes).toBe('https://example.com/x\nhttps://example.com/x')
  })

  it('instantané public : heure du serveur', async () => {
    expect((await getPublicSnapshot(c.d, c.code)).serverNow).toBe(T0)
    expect((await getPlayerSnapshot(c.d, c.code, c.a1)).serverNow).toBe(T0)
    expect((await getHostSnapshot(c.d, c.code)).serverNow).toBe(T0)
  })

  it('too_late après la deadline', async () => {
    vi.setSystemTime(T0 + 30_000 + 1)
    expect(await submitAnswer(c.d, c.code, c.b1, 'A')).toBe('too_late')
    expect(await attemptsOf(`${cmpIds.q}#0`)).toHaveLength(0)
  })

  it('instantanés pendant la manche', async () => {
    await submitAnswer(c.d, c.code, c.a1, 'A')
    const pub = await getPublicSnapshot(c.d, c.code)
    expect(pub.current!.round!.team).toMatchObject({ deadline: T0 + 30_000, answered: [c.teamA], results: null })
    expect(JSON.stringify(pub.current!.round!.team)).not.toContain('"A"')
    expect((await getPlayerSnapshot(c.d, c.code, c.a1)).myTeamAnswer).toBe('A')
    expect((await getPlayerSnapshot(c.d, c.code, c.b1)).myTeamAnswer).toBeNull()
  })

  it('révélation : points, résultats, pas de double comptage', async () => {
    await submitAnswer(c.d, c.code, c.a1, 'A')
    await act({ type: 'next' }) // révélation paire 0
    expect(await score(c.teamA)).toBe(3)
    expect(await score(c.teamB)).toBe(0)
    const r = (await getPublicSnapshot(c.d, c.code)).current!.round!.team!.results!
    expect(r).toContainEqual({ teamId: c.teamA, answer: 'A', correct: true })
    expect(r).toContainEqual({ teamId: c.teamB, answer: null, correct: false })
    await act({ type: 'prev' }); await act({ type: 'next' })
    expect(await score(c.teamA)).toBe(3)
    expect(await score(c.teamB)).toBe(0)
    await act({ type: 'prev' })
    expect(await submitAnswer(c.d, c.code, c.a1, 'A')).toBe('closed')
    expect(await score(c.teamA)).toBe(3)
  })

  it('acceptAttempt sur un vote d’équipe est refusé sans changer les scores', async () => {
    await submitAnswer(c.d, c.code, c.a1, 'A')
    const [v] = await attemptsOf(`${cmpIds.q}#0`)
    await act({ type: 'acceptAttempt', attemptId: v.id })
    expect(await score(c.teamA)).toBe(0)
    expect(await score(c.teamB)).toBe(0)
    expect((await getPublicSnapshot(c.d, c.code)).current!.round!.winner).toBeNull()
  })

  it('changement d’équipe : voit la réponse de l’équipe actuelle', async () => {
    await submitAnswer(c.d, c.code, c.a1, 'A')
    const g = (await c.store.getGameByCode(c.code))!
    const b1 = (await c.store.listPlayers(g.id)).find((p) => p.nickname === 'b1')!
    await c.store.updatePlayerTeam(b1.id, c.teamA) // déplacé au niveau du stockage : on vérifie la projection
    expect((await getPlayerSnapshot(c.d, c.code, c.b1)).myTeamAnswer).toBe('A')
  })
})

describe('réponses par équipe (classement)', () => {
  const clsIds = { title: crypto.randomUUID(), q: crypto.randomUUID() }
  const mk = (id: string, value: number) => ({ id, name: `N-${id}`, image: `${id}.jpg`, value, source: 'https://example.com/s' })
  const clsItems: QuizItemRow[] = [
    { id: clsIds.title, position: 0, kind: 'title', label: 'T', question: null },
    {
      id: clsIds.q, position: 1, kind: 'question', label: null,
      question: {
        id: crypto.randomUUID(), format: 'classement', points: 2,
        content: { prompt: 'Du plus petit au plus grand', direction: 'asc', unit: '', seconds: 60, items: [mk('aaa111', 1), mk('bbb222', 2), mk('ccc333', 3), mk('ddd444', 4)] },
      },
    },
  ]
  const key = `${clsIds.q}#0`
  const RIGHT = 'aaa111,bbb222,ccc333,ddd444'
  const WRONG = 'ddd444,ccc333,bbb222,aaa111'
  const score = async (team: string) => (await getPublicSnapshot(c.d, c.code)).teams.find((t) => t.id === team)!.score

  beforeEach(async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-01-01T12:00:00Z'))
    c = await setup(clsItems)
    await act({ type: 'start' }); await act({ type: 'next' }) // consigne (étape 0)
    await act({ type: 'next' }) // vote ouvert (étape 1)
  })
  afterEach(() => { vi.useRealTimers() })

  it('au-delà de 500 tentatives : chaque équipe garde sa réponse et marque ses points', async () => {
    expect(await submitAnswer(c.d, c.code, c.a1, RIGHT)).toBe('recorded')
    const g = (await c.store.getGameByCode(c.code))!
    const b = (await c.store.listPlayers(g.id)).find((p) => p.teamId === c.teamB)!
    for (let i = 0; i < 600; i++) {
      await c.store.insertAttempt({ gameId: g.id, roundKey: key, playerId: b.id, teamId: c.teamB, text: i % 2 ? RIGHT : WRONG, accepted: false })
    }
    expect((await getPlayerSnapshot(c.d, c.code, c.a1)).myTeamAnswer).toBe(RIGHT)
    expect((await getPlayerSnapshot(c.d, c.code, c.b1)).myTeamAnswer).toBe(RIGHT)
    expect((await getPublicSnapshot(c.d, c.code)).current!.round!.team!.answered).toEqual([c.teamA, c.teamB])
    const host = await getHostSnapshot(c.d, c.code)
    expect(host.attempts.map((a) => a.teamId).sort()).toEqual([c.teamA, c.teamB].sort())
    await act({ type: 'next' }) // révélation
    expect(await score(c.teamA)).toBe(8)
    expect(await score(c.teamB)).toBe(8)
    const r = (await getPublicSnapshot(c.d, c.code)).current!.round!.team!.results!
    expect(r).toContainEqual({ teamId: c.teamA, answer: RIGHT, correct: true })
  })

  it('télécommande : une seule tentative (la plus récente) par équipe', async () => {
    await submitAnswer(c.d, c.code, c.a1, WRONG)
    await submitAnswer(c.d, c.code, c.a2, RIGHT)
    await submitAnswer(c.d, c.code, c.b1, WRONG)
    const host = await getHostSnapshot(c.d, c.code)
    expect(host.attempts).toHaveLength(2)
    expect(host.attempts.find((a) => a.teamId === c.teamA)).toMatchObject({ text: RIGHT, nickname: 'a2' })
  })
})
