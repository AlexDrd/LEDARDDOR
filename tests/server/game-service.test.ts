import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryGameStore } from '@/server/memory-store'
import { RecordingBroadcaster, fxTopic, gameTopic, hostTopic } from '@/server/broadcaster'
import {
  addTestPlayer, createGame, getHostSnapshot, getPlayerSnapshot, getPublicSnapshot, hostAction, joinGame, playerWheel, sendReaction, setTeamJingle, simulateTeamAnswers, tickGame, startNextGame, submitAnswer,
  type Deps,
} from '@/server/game-service'
import { deriveSwappedNames, type SwapFaceContent } from '@/formats/swap-face/definition'
import type { QuizItemRow } from '@/server/store'
import { DEFAULT_WHEEL, wheelSegments } from '@/lib/wheel'
import { encodeWav } from '@/lib/wav'
import { offeredAvatars } from '@/lib/avatars'

const WHEEL_SEGMENTS = wheelSegments(DEFAULT_WHEEL)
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
/** Annonce du deuxième jeu : les joueurs peuvent invoquer la roue. */
const toSecondGame = async () => {
  const loadWheel = c.d.loadWheel
  c = await setup([...items.slice(0, 3), {
    id: ids.q2, position: 3, kind: 'question', label: null,
    question: { id: qids.q2, format: 'drapeaux', points: 1, content: { countryCode: 'ie', country: 'Irlande', aliases: [], flagImage: 'ie.png' } },
  }])
  c.d.introScreens = true
  c.d.loadWheel = loadWheel
  await act({ type: 'start' })
  for (let i = 0; i < 30; i++) {
    const cur = (await getPublicSnapshot(c.d, c.code)).current
    if (cur?.intro?.format === 'drapeaux') return
    if (cur?.round?.status === 'open') await submitAnswer(c.d, c.code, c.a1, ANSWER)
    await act({ type: 'next' })
  }
  throw new Error('deuxième jeu introuvable')
}

beforeEach(async () => { c = await setup() })

describe('game-service', () => {
  it('« Au programme » : un jeu de plus à chaque « Suivant », puis la roue et le premier jeu', async () => {
    c = await setup([{ ...items[0], label: 'Au programme' }, ...items.slice(1)])
    c.d.introScreens = true
    const shown = async () => (await getPublicSnapshot(c.d, c.code)).current?.programme
    await act({ type: 'start' })
    expect(await shown()).toEqual({ total: 1, shown: [] })
    await act({ type: 'next' })
    expect((await shown())?.shown.map((g) => g.title)).toEqual(['Swap Face'])
    await act({ type: 'next' }) // la roue est présentée
    await act({ type: 'next' })
    expect((await getPublicSnapshot(c.d, c.code)).current).toMatchObject({ kind: 'intro', label: 'Swap Face' })
    await act({ type: 'prev' })
    expect((await shown())?.shown).toHaveLength(1)
  })
  it('fin du programme : « Suivant » présente la roue, une seule fois, puis passe au jeu', async () => {
    c = await setup([{ ...items[0], label: 'Au programme' }, ...items.slice(1)])
    c.d.introScreens = true
    await act({ type: 'start' })
    const pub = () => getPublicSnapshot(c.d, c.code)
    const tap = async () => { const s = await pub(); await act({ type: 'nextFrom', index: 0, step: s.current!.step }) }
    expect((await getHostSnapshot(c.d, c.code)).nextWheel).toBeUndefined()
    for (let k = (await pub()).current!.programme!.total; k > 0; k--) await tap()
    expect((await getHostSnapshot(c.d, c.code)).nextWheel).toBe(true)
    await tap()
    await tap() // double appui : la roue reste
    expect(await pub()).toMatchObject({ wheel: { show: true }, current: { programme: {} } })
    expect((await getHostSnapshot(c.d, c.code)).nextWheel).toBeUndefined()
    // Rangée à la main : elle ne revient pas.
    await act({ type: 'wheelClose' })
    await tap()
    const after = await pub()
    expect(after.wheel).toBeNull()
    expect(after.current?.programme).toBeUndefined()
  })

  it('« Au programme » s’ajoute tout seul au début d’un quiz qui n’en a pas', async () => {
    c = await setup(items.filter((it) => it.kind === 'question'))
    Object.assign(c.d, { introScreens: true, autoProgramme: true })
    await act({ type: 'start' })
    expect((await getPublicSnapshot(c.d, c.code)).current?.programme).toEqual({ total: 1, shown: [] })
    for (let i = 0; i < 3; i++) await act({ type: 'next' }) // le jeu, la roue, puis l'annonce du jeu
    expect((await getPublicSnapshot(c.d, c.code)).current).toMatchObject({ kind: 'intro', label: 'Swap Face' })
  })
  it('dit à l’animateur, et à lui seul, quel quiz est joué', async () => {
    expect((await getHostSnapshot(c.d, c.code)).quizTitle).toBeNull()
    c.store.seedQuiz(quizId, items, 'Quiz de Noël')
    expect((await getHostSnapshot(c.d, c.code)).quizTitle).toBe('Quiz de Noël')
    expect(JSON.stringify([await getPublicSnapshot(c.d, c.code), await getPlayerSnapshot(c.d, c.code, c.a1)])).not.toContain('Quiz de Noël')
    vi.spyOn(c.store, 'getQuizTitles').mockRejectedValueOnce(new Error('panne'))
    vi.spyOn(console, 'warn').mockImplementationOnce(() => {})
    expect((await getHostSnapshot(c.d, c.code)).quizTitle).toBeNull() // la télécommande marche quand même
  })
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
    expect(host.players.find((p) => p.nickname === 'Sheepeo')).toMatchObject({ id: r.playerId, nickname: 'Sheepeo', teamId: null })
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

  it('l’animateur supprime un joueur : sa place et son emoji se libèrent, il peut se réinscrire au salon', async () => {
    const r = await joinGame(c.d, c.code, { nickname: 'Sheepeo' })
    const twin = await joinGame(c.d, c.code, { nickname: 'Sheepeo' })
    const avatar = (await getPlayerSnapshot(c.d, c.code, r.token)).me.avatar
    const before = (await getPublicSnapshot(c.d, c.code)).version
    await act({ type: 'removePlayer', playerId: r.playerId })
    await act({ type: 'removePlayer', playerId: r.playerId }) // double appui
    const pub = await getPublicSnapshot(c.d, c.code)
    expect(pub.version).toBe(before + 1)
    expect(pub.unassigned).toEqual(['Sheepeo'])
    expect((await getHostSnapshot(c.d, c.code)).players.map((p) => p.id)).toContain(twin.playerId)
    // Son téléphone revient à l'inscription (404), et son emoji est de nouveau libre.
    await expect(getPlayerSnapshot(c.d, c.code, r.token)).rejects.toThrow('introuvable')
    const back = await joinGame(c.d, c.code, { nickname: 'Sheepeo', avatar, token: r.token })
    expect((await getPlayerSnapshot(c.d, c.code, back.token)).me.avatar).toBe(avatar)
  })

  it('supprimer un joueur en pleine partie garde les points de l’équipe', async () => {
    await toQ1()
    await submitAnswer(c.d, c.code, c.b1, ANSWER)
    const score = async () => (await getPublicSnapshot(c.d, c.code)).teams.find((t) => t.id === c.teamB)!
    const won = (await score()).score
    expect(won).toBeGreaterThan(0)
    const b1 = (await getHostSnapshot(c.d, c.code)).players.find((p) => p.nickname === 'b1')!
    await act({ type: 'removePlayer', playerId: b1.id })
    expect(await score()).toMatchObject({ score: won, players: 0 })
    await expect(submitAnswer(c.d, c.code, c.b1, ANSWER)).rejects.toThrow()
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

  it('swap face : une faute de frappe est refusée, mais visible et validable à la main', async () => {
    await toQ1()
    expect(await submitAnswer(c.d, c.code, c.a1, 'Lionel Putine')).toBe('wrong')
    expect(await submitAnswer(c.d, c.code, c.a1, 'ionel putin')).toBe('wrong') // première lettre oubliée
    expect(await submitAnswer(c.d, c.code, c.a1, 'putin lionel')).toBe('won')
    const host = await getHostSnapshot(c.d, c.code)
    expect(host.attempts.map((a) => [a.text, a.accepted])).toEqual(expect.arrayContaining([['Lionel Putine', false], ['putin lionel', true]]))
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
    expect(snap.current?.round).toMatchObject({ status: 'closed', winner: { teamId: c.teamA } })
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
    expect(snap.current?.round).toMatchObject({ status: 'closed', winner: { teamId: c.teamA } })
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
    expect(snap.current?.round).toMatchObject({ status: 'closed', winner: { teamId: c.teamB } })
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

  it('invité de test (simulateur) : entre en pleine partie, placé dans l’équipe la moins remplie, et peut répondre', async () => {
    await toQ1()
    const r = await addTestPlayer(c.d, c.code, 'Tonton Gégé')
    expect(r.teamId).toBe(c.teamB) // A a 2 joueurs, B en a 1
    const me = await getPlayerSnapshot(c.d, c.code, r.token)
    expect(me.me).toMatchObject({ nickname: 'Tonton Gégé', teamId: c.teamB })
    expect(await submitAnswer(c.d, c.code, r.token, ANSWER)).toBe('won')
  })

  it('invité de test au salon : arrive sans équipe, comme un vrai joueur', async () => {
    const r = await addTestPlayer(c.d, c.code, 'Mamie Turbo')
    expect(r.teamId).toBeNull()
    expect((await getHostSnapshot(c.d, c.code)).players.some((p) => p.id === r.playerId)).toBe(true)
  })

  it('écrans d’annonce : avant la première question, l’écran présente le jeu (sans manche ouverte)', async () => {
    const d: Deps = { ...c.d, introScreens: true }
    await hostAction(d, c.code, { type: 'start' }) // titre
    await hostAction(d, c.code, { type: 'next' }) // annonce
    const intro = await getPublicSnapshot(d, c.code)
    expect(intro.current).toMatchObject({ kind: 'intro', label: 'Swap Face', intro: { format: 'swap-face' }, view: null, round: null })
    expect(await submitAnswer(d, c.code, c.a1, ANSWER)).toBe('closed')
    await hostAction(d, c.code, { type: 'next' })
    expect((await getPublicSnapshot(d, c.code)).current?.itemId).toBe(ids.q1)
    expect(await submitAnswer(d, c.code, c.a1, ANSWER)).toBe('won')
  })

  it('invité de test : refusé si la partie est terminée ou le pseudo vide', async () => {
    await expect(addTestPlayer(c.d, c.code, '  ')).rejects.toThrow()
    await act({ type: 'close' })
    await expect(addTestPlayer(c.d, c.code, 'Trop tard')).rejects.toThrow('terminée')
  })
})

describe('game-service — Drapeaux', () => {
  it('un pays voisin ou mal orthographié est refusé, le bon pays gagne', async () => {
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
    expect(await submitAnswer(d, code, token, 'Irland')).toBe('wrong')
    expect(await submitAnswer(d, code, token, 'irlande')).toBe('won')
  })
})

describe('roue des jokers', () => {
  const pub = () => getPublicSnapshot(c.d, c.code)
  const scoreOf = async (id: string) => (await pub()).teams.find((t) => t.id === id)!.score
  const idOf = (id: string) => WHEEL_SEGMENTS.findIndex((x) => x.id === id)
  /** Force la case tirée par la roue en cours (le tirage est aléatoire). */
  async function force(segment: number) {
    const g = (await c.store.getGameByCode(c.code))!
    await c.store.updateGameState(g.id, g.version, { ...g.state, wheel: { ...g.state.wheel!, segment }, wheelDrawn: [...g.state.wheelDrawn!.slice(0, -1), WHEEL_SEGMENTS[segment].id] })
  }

  it('pas de roue dans le salon', async () => {
    await expect(act({ type: 'wheelOpen', teamId: c.teamA })).rejects.toThrow('pendant la partie')
  })
  it('affichée d’abord, lancée ensuite ; toujours les mêmes cases ; points comptés une fois', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    let s = await pub()
    expect(s.wheel).toMatchObject({ spin: 1, teamId: c.teamA, segment: null, startedAt: null })
    expect(s.wheel!.pool).toHaveLength(WHEEL_SEGMENTS.length)
    expect(s.wheelSpins).toEqual({})
    await act({ type: 'wheelSpin', spin: 1 })
    await act({ type: 'wheelSpin', spin: 1 }) // double appui : un seul tirage
    s = await pub()
    expect(s.wheel!.segment).not.toBeNull()
    expect(s.wheelSpins).toEqual({ [c.teamA]: 1 })
    await force(idOf('plus2'))
    await act({ type: 'wheelApply', spin: 1 })
    await act({ type: 'wheelApply', spin: 1 })
    expect(await scoreOf(c.teamA)).toBe(2)
    await act({ type: 'next' }) // changer d'écran range la roue
    expect((await pub()).wheel).toBeNull()
    await act({ type: 'wheelOpen', teamId: c.teamB })
    // La case tirée n'est plus sur la roue, pour personne ; les autres gardent leur ordre.
    expect((await pub()).wheel!.pool).toEqual(WHEEL_SEGMENTS.map((_, i) => i).filter((i) => i !== idOf('plus2')))
  })
  it('relance : la roue revient avec cette case, le tirage suivant ne compte pas', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await act({ type: 'wheelSpin', spin: 1 })
    await force(idOf('relance'))
    await act({ type: 'wheelRespin', spin: 1 })
    let s = await pub()
    expect(s.wheel).toMatchObject({ spin: 2, segment: null, respin: true })
    expect(s.wheel!.pool).toContain(idOf('relance'))
    await act({ type: 'wheelSpin', spin: 2 })
    s = await pub()
    expect(s.wheelSpins).toEqual({ [c.teamA]: 1 })
  })
  it('l’appli compte la case même si la roue est rangée ou qu’on change d’écran sans l’avoir comptée', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await act({ type: 'wheelSpin', spin: 1 })
    await force(idOf('moins3'))
    await act({ type: 'wheelClose' })
    expect(await scoreOf(c.teamA)).toBe(-3)
    await act({ type: 'wheelOpen', teamId: c.teamB })
    await act({ type: 'wheelSpin', spin: 2 })
    await force(idOf('plus2'))
    await act({ type: 'next' })
    expect(await scoreOf(c.teamB)).toBe(2)
  })

  it('relance refusée sur une autre case ; ranger', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamB })
    await act({ type: 'wheelSpin', spin: 1 })
    await force(idOf('plus1'))
    await act({ type: 'wheelRespin', spin: 1 })
    expect((await pub()).wheel?.spin).toBe(1)
    await act({ type: 'wheelClose' })
    expect((await pub()).wheel).toBeNull()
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

  it('singes sur tout l’écran quand tout le monde s’est trompé, un peu après la révélation', async () => {
    c.d.wrongFx = () => 0.99
    const wrong = async () => (await getPublicSnapshot(c.d, c.code)).fx?.wrong
    await submitAnswer(c.d, c.code, c.a1, 'B')
    await submitAnswer(c.d, c.code, c.b1, 'B')
    expect(await wrong()).toBeUndefined() // pendant le vote, rien ne souffle que c'est faux
    await act({ type: 'next' })
    expect(await wrong()).toEqual({ n: 1, at: T0 + 1500, teamId: c.teamA, text: '', everywhere: true })
    // Paire suivante : une seule bonne réponse suffit pour qu'ils restent cachés.
    await act({ type: 'next' })
    await submitAnswer(c.d, c.code, c.a1, 'B')
    await submitAnswer(c.d, c.code, c.b1, 'A')
    await act({ type: 'next' })
    expect((await wrong())?.n).toBe(1)
  })

  it('sans faute : +1 point à la dernière paire, seulement si toutes les paires sont justes', async () => {
    await submitAnswer(c.d, c.code, c.a1, 'A')
    await submitAnswer(c.d, c.code, c.b1, 'A')
    await act({ type: 'next' }) // paire 0 révélée : A et B justes
    expect(await score(c.teamA)).toBe(3)
    expect((await getPublicSnapshot(c.d, c.code)).current!.round!.team!.perfect).toBeUndefined()
    await act({ type: 'next' }) // paire 1 ouverte
    await submitAnswer(c.d, c.code, c.a1, 'B')
    await submitAnswer(c.d, c.code, c.b1, 'A')
    await act({ type: 'next' }) // paire 1 révélée
    expect(await score(c.teamA)).toBe(7) // 3 + 3 + 1 sans faute
    expect(await score(c.teamB)).toBe(3)
    expect((await getPublicSnapshot(c.d, c.code)).current!.round!.team!.perfect).toEqual([c.teamA])
    await act({ type: 'prev' }); await act({ type: 'next' })
    expect(await score(c.teamA)).toBe(7)
  })

  it('aucun vote : pas de singes', async () => {
    c.d.wrongFx = () => 0.99
    await act({ type: 'next' })
    expect((await getPublicSnapshot(c.d, c.code)).fx?.wrong).toBeUndefined()
  })

  it('télécommande : réponse de la paire en cours uniquement, sans les sources', async () => {
    let h = (await getHostSnapshot(c.d, c.code)).host!
    expect(h.answer).toBe('Paire 1/2 : A — x 10 m / y 5 m')
    await act({ type: 'next' }); await act({ type: 'next' }) // paire 1 ouverte (étape 3)
    h = (await getHostSnapshot(c.d, c.code)).host!
    expect(h.answer).toBe('Paire 2/2 : B — z 1 m / w 2 m')
    expect(h.notes).toBe('')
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

  it('temps écoulé : la réponse s’affiche toute seule, une seule fois, et les points tombent', async () => {
    await submitAnswer(c.d, c.code, c.a1, 'A')
    const { revealAt } = (await getPublicSnapshot(c.d, c.code)).current!.round!.team!
    expect(revealAt).toBeGreaterThan(T0 + 30_000)
    vi.setSystemTime(T0 + 30_000)
    expect(await tickGame(c.d, c.code)).toBe(false)
    vi.setSystemTime(revealAt! + 1)
    await Promise.all([tickGame(c.d, c.code), tickGame(c.d, c.code), tickGame(c.d, c.code)])
    const pub = await getPublicSnapshot(c.d, c.code)
    expect(pub.current).toMatchObject({ step: 2, view: { data: { winner: 'A' } }, round: { team: { revealAt: null } } })
    expect(await score(c.teamA)).toBe(3)
    expect(await tickGame(c.d, c.code)).toBe(false)
    // Revenir en arrière ne relance ni le chrono ni la réponse.
    await act({ type: 'prev' })
    expect(await tickGame(c.d, c.code)).toBe(false)
    expect((await getPublicSnapshot(c.d, c.code)).current).toMatchObject({ step: 1, round: { team: { revealAt: null } } })
  })

  it('temps écoulé derrière les scores : la réponse attend qu’on les range', async () => {
    const { revealAt } = (await getPublicSnapshot(c.d, c.code)).current!.round!.team!
    await act({ type: 'toggleScores' })
    vi.setSystemTime(revealAt! + 1)
    expect((await getPublicSnapshot(c.d, c.code)).current!.round!.team!.revealAt).toBeNull()
    expect(await tickGame(c.d, c.code)).toBe(false)
    await act({ type: 'toggleScores' })
    expect(await tickGame(c.d, c.code)).toBe(true)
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
    expect(r).toContainEqual(expect.objectContaining({ teamId: c.teamA, answer: 'A', correct: true }))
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

  it('pendant toute la révélation, chaque joueur retrouve la réponse de son équipe', async () => {
    await submitAnswer(c.d, c.code, c.a1, WRONG)
    for (let step = 2; step <= 6; step++) {
      await act({ type: 'next' })
      const mine = await getPlayerSnapshot(c.d, c.code, c.a2)
      expect(mine.current).toMatchObject({ step, round: { status: 'closed' } })
      expect(mine.myTeamAnswer).toBe(WRONG)
      expect((await getPlayerSnapshot(c.d, c.code, c.b1)).myTeamAnswer).toBeNull()
    }
  })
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
    expect(await score(c.teamA)).toBe(9) // 4 bien placés × 2 + 1 sans faute
    expect(await score(c.teamB)).toBe(9)
    const r = (await getPublicSnapshot(c.d, c.code)).current!.round!.team!.results!
    expect(r).toContainEqual(expect.objectContaining({ teamId: c.teamA, answer: RIGHT, correct: true }))
  })

  it('sans faute : +1 point à l’équipe qui a tout bien placé, une seule fois', async () => {
    await submitAnswer(c.d, c.code, c.a1, RIGHT)
    await submitAnswer(c.d, c.code, c.b1, 'bbb222,aaa111,ccc333,ddd444')
    await act({ type: 'next' }) // révélation
    expect(await score(c.teamA)).toBe(9)
    expect(await score(c.teamB)).toBe(4)
    await act({ type: 'prev' }); await act({ type: 'next' })
    expect(await score(c.teamA)).toBe(9)
  })

  it('classement : la révélation reste à la main de l’animateur', async () => {
    vi.setSystemTime(Date.now() + 120_000)
    expect((await getPublicSnapshot(c.d, c.code)).current!.round!.team!.revealAt).toBeNull()
    expect(await tickGame(c.d, c.code)).toBe(false)
  })

  it('simulateur : les équipes sans vote répondent un ordre valide, puis marquent leurs points', async () => {
    await submitAnswer(c.d, c.code, c.a1, WRONG)
    expect(await simulateTeamAnswers(c.d, c.code, () => 0)).toBe(1) // seule B n'avait pas voté ; 0 échange = bon ordre
    expect((await getPublicSnapshot(c.d, c.code)).current!.round!.team!.answered.sort()).toEqual([c.teamA, c.teamB].sort())
    expect(await simulateTeamAnswers(c.d, c.code)).toBe(0)
    await act({ type: 'next' }) // révélation
    expect(await score(c.teamB)).toBe(9)
    await expect(simulateTeamAnswers(c.d, c.code)).rejects.toThrow('Aucun vote')
  })

  it('simulateur : une équipe vide reçoit un robot', async () => {
    const g = (await c.store.getGameByCode(c.code))!
    for (const p of await c.store.listPlayers(g.id)) if (p.teamId === c.teamB) await c.store.updatePlayerTeam(p.id, null)
    expect(await simulateTeamAnswers(c.d, c.code, Math.random)).toBe(2)
    expect((await c.store.listPlayers(g.id)).some((p) => p.nickname === 'Robot B' && p.teamId === c.teamB)).toBe(true)
  })

  it('télécommande : « Suivant » annonce le chrono qu’il va lancer', async () => {
    expect((await getHostSnapshot(c.d, c.code)).nextTimer).toBeNull() // chrono déjà en cours
    await act({ type: 'prev' })
    expect((await getHostSnapshot(c.d, c.code)).nextTimer).toBe(60)
    await act({ type: 'next' }); await act({ type: 'next' }) // révélation : manche jouée
    await act({ type: 'prev' }); await act({ type: 'prev' })
    expect((await getHostSnapshot(c.d, c.code)).nextTimer).toBeNull()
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

describe('enchaîner sur un autre quiz', () => {
  it('refusé tant que la partie n’est pas terminée', async () => {
    await expect(startNextGame(c.d, c.code, quizId)).rejects.toThrow('pas terminée')
  })
  it('mêmes équipes et joueurs (même jeton), code retenu par la partie terminée, un seul lancement', async () => {
    await toQ1()
    await act({ type: 'end' })
    const { code: next } = await startNextGame(c.d, c.code, quizId)
    expect(next).not.toBe(c.code)
    expect((await getPublicSnapshot(c.d, c.code)).nextCode).toBe(next)
    expect((await startNextGame(c.d, c.code, quizId)).code).toBe(next)
    const pub = await getPublicSnapshot(c.d, next)
    expect(pub.phase).toBe('lobby')
    expect(pub.teams.map((t) => [t.name, t.color, t.players])).toEqual([['A', '#f00', 2], ['B', '#00f', 1]])
    const me = await getPlayerSnapshot(c.d, next, c.b1)
    expect(me.teams.find((t) => t.id === me.me.teamId)?.name).toBe('B')
  })
})

describe('effets d’ambiance', () => {
  const pub = () => getPublicSnapshot(c.d, c.code)
  it('corne de bateau : un double appui n’en lance qu’une', async () => {
    await act({ type: 'horn' })
    await act({ type: 'horn' })
    expect((await pub()).fx?.horn?.n).toBe(1)
  })
  it('son de la case rejoué : jamais pendant la rotation, mais encore après avoir rangé la roue', async () => {
    await toQ1()
    await act({ type: 'wheelSound' })
    expect((await pub()).fx?.replay).toBeUndefined()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await act({ type: 'wheelSpin', spin: 1 })
    await act({ type: 'wheelSound' })
    expect((await pub()).fx?.replay).toBeUndefined()
    const { wheelLast } = await pub()
    expect(wheelLast).toBeTruthy()
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000)
    await act({ type: 'wheelSound' })
    await act({ type: 'wheelClose' })
    await act({ type: 'wheelSound' })
    expect((await pub()).fx?.replay).toMatchObject({ n: 2, case: wheelLast })
    vi.restoreAllMocks()
  })
  it('table à sons : la case choisie se joue même pendant la rotation ; une case inconnue, jamais', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await act({ type: 'wheelSound', case: 'plus1' })
    expect((await pub()).fx?.replay).toMatchObject({ n: 1, case: 'plus1' })
    await act({ type: 'wheelSpin', spin: 1 })
    await act({ type: 'wheelSound', case: 'vol' })
    expect((await pub()).fx?.replay).toMatchObject({ n: 2, case: 'vol' })
    await act({ type: 'wheelSound', case: 'inconnue' })
    expect((await pub()).fx?.replay?.n).toBe(2)
    await act({ type: 'wheelSound', case: null })
    expect((await pub()).fx?.replay).toMatchObject({ n: 3, case: '' })
  })
  it('Swap Face : mauvaises réponses montrées avec le singe, même coup sur coup', async () => {
    c.d.wrongFx = () => 0
    await toQ1()
    expect(await submitAnswer(c.d, c.code, c.a1, 'Zidane')).toBe('wrong')
    expect((await pub()).fx?.wrong).toMatchObject({ n: 1, teamId: c.teamA, text: 'Zidane' })
    expect(await submitAnswer(c.d, c.code, c.b1, 'Platini')).toBe('wrong')
    expect((await pub()).fx?.wrong).toMatchObject({ n: 2, teamId: c.teamB, text: 'Platini' })
    expect(await submitAnswer(c.d, c.code, c.a1, ANSWER)).toBe('won')
  })
  it('drapeaux : une pause entre deux singes', async () => {
    c = await setup([items[0], {
      id: ids.q1, position: 1, kind: 'question', label: null,
      question: { id: qids.q1, format: 'drapeaux', points: 1, content: { countryCode: 'ie', country: 'Irlande', aliases: [], flagImage: 'ie.png' } },
    }])
    c.d.wrongFx = () => 0
    await toQ1()
    expect(await submitAnswer(c.d, c.code, c.a1, 'Italie')).toBe('wrong')
    expect(await submitAnswer(c.d, c.code, c.b1, 'Mexique')).toBe('wrong')
    expect((await pub()).fx?.wrong).toMatchObject({ n: 1, text: 'Italie' })
  })
  it('presque juste : rien à la télé ; sans tirage, jamais de singe', async () => {
    c.d.wrongFx = () => 0
    await toQ1()
    expect(await submitAnswer(c.d, c.code, c.a1, 'Lionel Putine')).toBe('wrong')
    expect((await pub()).fx?.wrong).toBeUndefined()
    c.d.wrongFx = undefined
    await submitAnswer(c.d, c.code, c.a1, 'Zidane')
    expect((await pub()).fx?.wrong).toBeUndefined()
  })
  it('jeu du raciste : le singe partout, à chaque mauvaise réponse, sans tirage ni pause', async () => {
    c = await setup([
      { id: ids.title, position: 0, kind: 'title', label: 'Bienvenue', question: null },
      { id: ids.q1, position: 1, kind: 'question', label: null, question: { id: qids.q1, format: 'raciste', points: 1, content: { photo: 'p.jpg', name: 'Han Ying', country: 'Allemagne', aliases: [], note: '' } } },
    ])
    c.d.wrongFx = () => 0.99
    await toQ1()
    expect(await submitAnswer(c.d, c.code, c.a1, 'Japon')).toBe('wrong')
    expect((await pub()).fx?.wrong).toMatchObject({ n: 1, teamId: c.teamA, text: 'Japon', everywhere: true })
    expect(await submitAnswer(c.d, c.code, c.b1, 'Chine')).toBe('wrong')
    expect((await pub()).fx?.wrong).toMatchObject({ n: 2, teamId: c.teamB, text: 'Chine', everywhere: true })
    // Presque juste : les singes sortent, mais sans souffler la réponse.
    expect(await submitAnswer(c.d, c.code, c.a1, 'Alemagne')).toBe('wrong')
    expect((await pub()).fx?.wrong).toMatchObject({ n: 3, text: '', everywhere: true })
    // La nationalité vaut le pays ; la réponse s'affiche toute seule à la télé, sans l'animateur.
    expect((await pub()).current?.view?.data).not.toHaveProperty('country')
    expect(await submitAnswer(c.d, c.code, c.a1, 'allemande')).toBe('won')
    expect((await pub()).current).toMatchObject({ step: 1, view: { data: { country: 'Allemagne' } }, round: { status: 'closed', winner: { teamId: c.teamA } } })
    expect((await pub()).fx?.wrong?.n).toBe(3)
  })
})

describe('bonus de la roue gardés pour plus tard', () => {
  const pub = () => getPublicSnapshot(c.d, c.code)
  const scoreOf = async (id: string) => (await pub()).teams.find((t) => t.id === id)!.score
  const duel = (id: string, position: number, content: unknown): QuizItemRow => ({ id, position, kind: 'question', label: null, question: { id: crypto.randomUUID(), format: 'duel', points: 3, content } })
  const faces = Array.from({ length: 4 }, (_, i) => ({ name: `N${i}`, image: `${i}.png` }))
  const quiz: QuizItemRow[] = [
    items[0], items[1],
    duel('calcul', 2, { variant: 'calcul', lives: 3, calcs: [{ q: '1+1', a: '2' }] }),
    duel('mots', 3, { variant: 'orthographe', lives: 2, words: ['un', 'deux', 'trois', 'quatre', 'cinq'] }),
    { ...items[3], position: 4 },
    duel('visages', 5, { variant: 'visages', lives: 1, faces, seconds: 10 }),
  ]
  beforeEach(async () => {
    c = await setup(quiz)
    c.d.introScreens = true
    await act({ type: 'start' })
  })
  /** L'équipe tombe sur cette case, la roue est rangée. */
  async function draw(teamId: string, id: string) {
    await act({ type: 'wheelOpen', teamId })
    const { spin } = (await pub()).wheel!
    await act({ type: 'wheelSpin', spin })
    const g = (await c.store.getGameByCode(c.code))!
    const segment = WHEEL_SEGMENTS.findIndex((x) => x.id === id)
    await c.store.updateGameState(g.id, g.version, { ...g.state, wheel: { ...g.state.wheel!, segment } })
    await act({ type: 'wheelClose' })
  }
  const indexOf = async (id: string) => {
    const s = await getHostSnapshot(c.d, c.code)
    for (let i = 0; i < s.total; i++) {
      await act({ type: 'goTo', index: i })
      if ((await pub()).current?.itemId === id) return i
    }
    throw new Error(id)
  }
  const to = async (id: string) => act({ type: 'goTo', index: await indexOf(id) })

  it('une vie de plus : montrée jusqu’au prochain duel à vies, comptée dans ce duel, puis disparue', async () => {
    await draw(c.teamA, 'bouclier')
    expect((await pub()).held).toEqual([expect.objectContaining({ teamId: c.teamA, keep: 'vie', case: 'bouclier', now: false, game: 'Duel d’orthographe' })])
    await to('calcul') // course sans vies : le bonus attend
    expect((await pub()).held).toMatchObject([{ now: false }])
    await to('mots')
    expect((await pub()).held).toMatchObject([{ now: true }])
    expect((await pub()).current!.view!.data.teamLives).toEqual({ [c.teamA]: 3, [c.teamB]: 2 })
    await act({ type: 'next' })
    const lives = async () => Object.fromEntries((await pub()).current!.round!.duel!.teams.map((t) => [t.teamId, t.lives]))
    expect(await lives()).toEqual({ [c.teamA]: 3, [c.teamB]: 2 })
    for (let n = 0; n < 4; n++) await act({ type: 'duelJudge', ok: false, expected: n })
    expect(await lives()).toEqual({ [c.teamA]: 1, [c.teamB]: 0 })
    expect((await pub()).current!.round!.duel!.winnerTeamId).toBe(c.teamA)
    expect(await scoreOf(c.teamA)).toBe(3)
    await to('visages')
    expect((await pub()).held).toEqual([])
    expect((await pub()).current!.view!.data.teamLives).toBeUndefined()
  })
  it('une vie de moins dans un duel à une seule vie : personne sous 1, les autres n’en gagnent pas', async () => {
    await to(ids.q2)
    await draw(c.teamB, 'coeur')
    await to('visages')
    expect((await pub()).held).toMatchObject([{ teamId: c.teamB, keep: 'vie-perdue', now: true }])
    expect((await pub()).current!.view!.data.teamLives).toBeUndefined()
  })
  it('une vie de moins dans un duel à plusieurs vies : une de moins pour cette équipe seulement', async () => {
    await draw(c.teamB, 'coeur')
    await to('mots') // duel à 2 vies
    expect((await pub()).current!.view!.data.teamLives).toEqual({ [c.teamA]: 2, [c.teamB]: 1 })
  })
  it('une vie de plus dans un duel à une seule vie : elle s’ajoute', async () => {
    await to(ids.q2)
    await draw(c.teamA, 'bouclier')
    await to('visages')
    expect((await pub()).current!.view!.data.teamLives).toEqual({ [c.teamA]: 2, [c.teamB]: 1 })
  })
  it('points doublés : pour cette équipe, dans le jeu annoncé seulement', async () => {
    await act({ type: 'goTo', index: (await indexOf('mots')) - 1 }) // annonce du duel
    await draw(c.teamA, 'double')
    expect((await pub()).held).toMatchObject([{ keep: 'double', now: false, game: 'Duel d’orthographe' }])
    await act({ type: 'next' })
    await act({ type: 'next' })
    for (const [n, ok] of [true, false, true, false].entries()) await act({ type: 'duelJudge', ok, expected: n })
    expect((await pub()).held).toMatchObject([{ now: true }])
    expect(await scoreOf(c.teamA)).toBe(6)
    expect(await scoreOf(c.teamB)).toBe(0)
    await to(ids.q2)
    expect((await pub()).held).toEqual([])
    while ((await pub()).current!.round?.status !== 'open') await act({ type: 'next' })
    await submitAnswer(c.d, c.code, c.a1, 'Elon MACRON')
    expect(await scoreOf(c.teamA)).toBe(7)
  })
  it('l’autre équipe ne profite pas du double ; l’animateur peut retirer un bonus', async () => {
    await act({ type: 'next' }) // annonce du premier jeu
    await draw(c.teamB, 'double')
    while ((await pub()).current!.round?.status !== 'open') await act({ type: 'next' })
    await submitAnswer(c.d, c.code, c.a1, ANSWER)
    expect(await scoreOf(c.teamA)).toBe(1)
    const [{ id }] = (await pub()).held!
    await act({ type: 'heldRemove', id })
    expect((await pub()).held).toEqual([])
  })
})

describe('roue réglée dans l’Atelier', () => {
  const pub = () => getPublicSnapshot(c.d, c.code)
  const custom = (points: number) => ({
    ...DEFAULT_WHEEL, title: 'MA ROUE', spins: 1,
    cases: [
      { ...DEFAULT_WHEEL.cases[0], id: 'a', label: 'A', count: 1, effect: { kind: 'points' as const, points } },
      { ...DEFAULT_WHEEL.cases[0], id: 'b', label: 'B', count: 1, effect: { kind: 'points' as const, points } },
    ],
  })
  it('lue au début de la partie et à chaque roue ; une roue affichée garde ses cases', async () => {
    let config = custom(7)
    c.d.loadWheel = async () => config
    expect((await pub()).wheelConfig).toBeUndefined()
    await toQ1()
    expect((await pub()).wheelConfig).toMatchObject({ title: 'MA ROUE', spins: 1 })
    await act({ type: 'wheelOpen', teamId: c.teamA })
    config = custom(40)
    await act({ type: 'wheelSpin', spin: 1 })
    await act({ type: 'wheelApply', spin: 1 })
    expect((await pub()).teams.find((t) => t.id === c.teamA)!.score).toBe(7)
    await act({ type: 'wheelOpen', teamId: c.teamB })
    expect((await pub()).wheelConfig!.cases[0].effect).toEqual({ kind: 'points', points: 40 })
    expect((await pub()).wheel!.pool).toHaveLength(1) // l'autre case est déjà sortie
  })
  it('réglages illisibles : la partie continue avec la roue qu’elle a', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    c.d.loadWheel = async () => { throw new Error('panne') }
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    expect((await pub()).wheel!.pool).toHaveLength(WHEEL_SEGMENTS.length)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
  it('nombre de tours réglé : l’équipe ne peut plus invoquer la roue', async () => {
    c.d.loadWheel = async () => custom(1)
    await toSecondGame()
    expect(await playerWheel(c.d, c.code, c.a1, 0, 'open')).toBe(true)
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(true)
    await act({ type: 'wheelClose' })
    expect(await playerWheel(c.d, c.code, c.a1, 0, 'open')).toBe(false)
  })
})

describe('roue lancée par un joueur', () => {
  const pub = () => getPublicSnapshot(c.d, c.code)
  it('chacun son tour : qui a lancé attend que toute l’équipe l’ait fait', async () => {
    const waits = async (token: string) => (await getPlayerSnapshot(c.d, c.code, token)).wheelWaitsFor
    const turn = async (spin: number) => { await act({ type: 'wheelClose' }); await act({ type: 'wheelOpen', teamId: c.teamA }); expect((await pub()).wheel!.spin).toBe(spin) }
    c.d.loadWheel = async () => ({ ...DEFAULT_WHEEL, cases: DEFAULT_WHEEL.cases.filter((x) => x.effect.kind !== 'respin') })
    await toQ1()
    await turn(1)
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(true)
    await turn(2)
    expect(await waits(c.a1)).toEqual(['a2'])
    expect(await waits(c.a2)).toEqual([])
    expect(await playerWheel(c.d, c.code, c.a1, 2, 'spin')).toBe(false)
    expect(await playerWheel(c.d, c.code, c.a2, 2, 'spin')).toBe(true)
    await turn(3) // tout le monde est passé : a1 peut de nouveau
    expect(await waits(c.a1)).toEqual([])
    expect(await playerWheel(c.d, c.code, c.a1, 3, 'spin')).toBe(true)
    await turn(4)
    expect(await playerWheel(c.d, c.code, c.a1, 4, 'spin')).toBe(false)
  })
  it('une relance continue le même tour : le même joueur peut la lancer', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(true)
    const g = (await c.store.getGameByCode(c.code))!
    const relance = WHEEL_SEGMENTS.findIndex((x) => x.id === 'relance')
    await c.store.updateGameState(g.id, g.version, { ...g.state, wheel: { ...g.state.wheel!, segment: relance } })
    await act({ type: 'wheelRespin', spin: 1 })
    expect((await getPlayerSnapshot(c.d, c.code, c.a1)).wheelWaitsFor).toEqual([])
    expect(await playerWheel(c.d, c.code, c.a1, 2, 'spin')).toBe(true)
  })
  it('tombée sur Relance : l’équipe la relance directement de son téléphone, une seule fois', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(true)
    const relance = WHEEL_SEGMENTS.findIndex((x) => x.id === 'relance')
    const land = async (segment: number, startedAt: number) => {
      const g = (await c.store.getGameByCode(c.code))!
      await c.store.updateGameState(g.id, g.version, { ...g.state, wheel: { ...g.state.wheel!, segment, startedAt } })
    }
    await land(relance, Date.now())
    expect(await playerWheel(c.d, c.code, c.a2, 1, 'respin')).toBe(false) // la roue tourne encore
    await land(relance, Date.now() - 60_000)
    await expect(playerWheel(c.d, c.code, c.b1, 1, 'respin')).rejects.toThrow('autre équipe')
    expect(await playerWheel(c.d, c.code, c.a2, 1, 'respin')).toBe(true)
    const w = (await pub()).wheel!
    expect(w).toMatchObject({ spin: 2, teamId: c.teamA, respin: true, by: 'a2' })
    expect(w.segment).not.toBeNull()
    expect(w.startedAt).not.toBeNull()
    expect((await pub()).wheelSpins).toEqual({ [c.teamA]: 1 }) // la relance ne coûte pas de tour
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'respin')).toBe(false) // trop tard : déjà relancée
    await land(WHEEL_SEGMENTS.findIndex((x) => x.id === 'plus1'), Date.now() - 60_000)
    expect(await playerWheel(c.d, c.code, c.a1, 2, 'respin')).toBe(false) // pas une case Relance
  })
  it('un joueur de l’équipe la lance, son pseudo est affiché ; le suivant arrive trop tard', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    expect(await playerWheel(c.d, c.code, c.a2, 1, 'spin')).toBe(true)
    const first = (await pub()).wheel!
    expect(first).toMatchObject({ by: 'a2' })
    expect(first.segment).not.toBeNull()
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(false)
    expect((await pub()).wheel).toEqual(first)
    expect((await pub()).wheelSpins).toEqual({ [c.teamA]: 1 })
  })
  it('refusée à l’autre équipe, à un inconnu, et sans roue affichée', async () => {
    await toQ1()
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(false)
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await expect(playerWheel(c.d, c.code, c.b1, 1, 'spin')).rejects.toThrow('autre équipe')
    await expect(playerWheel(c.d, c.code, 'inconnu', 1, 'spin')).rejects.toThrow('introuvable')
    expect((await pub()).wheel!.segment).toBeNull()
  })
  it('ranger sans lancer : aucun tour perdu ; une roue lancée ne se range plus d’un téléphone', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await expect(playerWheel(c.d, c.code, c.b1, 1, 'close')).rejects.toThrow('autre équipe')
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'close')).toBe(true)
    expect((await pub()).wheel).toBeNull()
    expect((await pub()).wheelSpins).toEqual({})
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await act({ type: 'wheelSpin', spin: 2 }) // le numéro de roue ne se répète pas
    expect((await pub()).wheel!.segment).not.toBeNull()
    expect(await playerWheel(c.d, c.code, c.a1, 2, 'close')).toBe(false)
    expect((await pub()).wheel).not.toBeNull()
  })
  it('invoquée par un joueur à l’annonce d’un jeu seulement : jamais par-dessus une réponse, les scores ou un tableau', async () => {
    const calls = () => playerWheel(c.d, c.code, c.b1, 0, 'open')
    const tried: string[] = []
    await toSecondGame()
    while ((await pub()).current!.kind !== 'title') await act({ type: 'prev' })
    for (let i = 0; i < 30; i++) {
      const cur = (await pub()).current!
      if (cur.intro?.format === 'drapeaux') break
      tried.push(cur.kind)
      expect(await calls()).toBe(false)
      await act({ type: 'next' })
    }
    expect(new Set(tried)).toEqual(new Set(['title', 'intro', 'question', 'scores'])) // l'annonce du premier jeu : pas encore
    expect((await pub()).wheelReady).toBe(true)
    expect(await calls()).toBe(true)
    expect((await pub()).wheel).toMatchObject({ teamId: c.teamB, calledBy: 'b1', segment: null })
    expect(await playerWheel(c.d, c.code, c.a1, 0, 'open')).toBe(false) // déjà une roue à l'écran
    await act({ type: 'wheelClose' })
    await act({ type: 'next' })
    expect((await pub()).current).toMatchObject({ kind: 'intro', intro: { board: { number: 1 } } }) // tableau vide : le jeu a commencé
    expect(await calls()).toBe(false)
  })
  it('présentée par l’animateur dès le salon : personne ne la lance, rien n’est compté, elle s’en va quand la partie commence', async () => {
    await act({ type: 'wheelShow' })
    const w = (await pub()).wheel!
    expect(w).toMatchObject({ show: true, teamId: '', segment: null })
    expect(w.pool).toHaveLength(WHEEL_SEGMENTS.length)
    await act({ type: 'wheelSpin', spin: w.spin })
    expect(await playerWheel(c.d, c.code, c.a1, w.spin, 'spin')).toBe(false)
    expect(await playerWheel(c.d, c.code, c.a1, w.spin, 'close')).toBe(false)
    expect((await pub()).wheel).toEqual(w)
    await act({ type: 'start' })
    expect((await pub()).wheel).toBeNull()
    await act({ type: 'wheelShow' }) // aussi sur l'écran titre
    await act({ type: 'wheelClose' })
    expect(await pub()).toMatchObject({ wheel: null, wheelSpins: {} })
  })
  it('bloquée par l’animateur : les téléphones ne peuvent plus rien, lui oui', async () => {
    await toSecondGame()
    await act({ type: 'wheelLock', locked: true })
    expect((await pub()).wheelLocked).toBe(true)
    expect(await playerWheel(c.d, c.code, c.a1, 0, 'open')).toBe(false)
    await act({ type: 'wheelOpen', teamId: c.teamA })
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(false)
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'close')).toBe(false)
    await act({ type: 'wheelLock', locked: false })
    expect(await playerWheel(c.d, c.code, c.a1, 1, 'spin')).toBe(true)
  })
  it('plus de tour restant : plus d’invocation', async () => {
    await toSecondGame()
    for (let i = 1; i <= 3; i++) {
      expect(await playerWheel(c.d, c.code, c.a1, 0, 'open')).toBe(true)
      expect(await playerWheel(c.d, c.code, i % 2 ? c.a1 : c.a2, i, 'spin')).toBe(true)
      await act({ type: 'wheelClose' })
    }
    expect(await playerWheel(c.d, c.code, c.a1, 0, 'open')).toBe(false)
  })
  it('lancée par l’animateur : pas de pseudo', async () => {
    await toQ1()
    await act({ type: 'wheelOpen', teamId: c.teamA })
    await act({ type: 'wheelSpin', spin: 1 })
    expect((await pub()).wheel!.by).toBeUndefined()
  })
})

describe('réactions, cris d’équipe et ambiance', () => {
  const sent = () => c.b.messages.filter((m) => m.topic === fxTopic(c.code))
  const cry = encodeWav(new Float32Array(800), 8000)
  const saved: string[] = []
  beforeEach(() => {
    saved.length = 0
    c.d.saveJingle = async (file) => { saved.push(file) }
  })

  it('une réaction ne part qu’une fois la réponse tombée', async () => {
    await toQ1()
    expect((await getPublicSnapshot(c.d, c.code)).reactionsOpen).toBe(false)
    expect(await sendReaction(c.d, c.code, c.a1, [{ reaction: 'reaction-rire', n: 1 }])).toBe(false)
    await submitAnswer(c.d, c.code, c.a1, ANSWER)
    expect((await getPublicSnapshot(c.d, c.code)).reactionsOpen).toBe(true)
    expect(await sendReaction(c.d, c.code, c.b1, [{ reaction: 'reaction-tomate', n: 1 }])).toBe(true)
    expect(sent()).toEqual([{ topic: fxTopic(c.code), event: 'reaction', payload: { who: expect.stringMatching(/^[\w-]{10}$/), taps: [{ reaction: 'reaction-tomate', n: 1 }] } }]) // anonyme : ni pseudo ni équipe
    await expect(sendReaction(c.d, c.code, 'inconnu', [{ reaction: 'reaction-rire', n: 1 }])).rejects.toThrow('introuvable')
  })

  it('l’animateur coupe les réactions', async () => {
    await toQ1()
    await submitAnswer(c.d, c.code, c.a1, ANSWER)
    await act({ type: 'ambiance', key: 'reactions', on: false })
    expect((await getPublicSnapshot(c.d, c.code)).reactionsOpen).toBe(false)
    expect(await sendReaction(c.d, c.code, c.b1, [{ reaction: 'reaction-rire', n: 1 }])).toBe(false)
    await act({ type: 'ambiance', key: 'reactions', on: true })
    expect(await sendReaction(c.d, c.code, c.b1, [{ reaction: 'reaction-rire', n: 1 }])).toBe(true)
  })

  it('une mauvaise réponse prévient la télé sans dire laquelle', async () => {
    await toQ1()
    await submitAnswer(c.d, c.code, c.a1, 'nawak')
    expect(sent()).toEqual([{ topic: fxTopic(c.code), event: 'answer', payload: {} }])
  })

  it('cri d’équipe : enregistré au salon, remplacé, coupé même s’il est refait', async () => {
    await setTeamJingle(c.d, c.code, c.a1, cry)
    expect((await getPublicSnapshot(c.d, c.code)).jingles).toMatchObject({ [c.teamA]: { file: c.teamA, by: 'a1' } })
    await act({ type: 'jingleMute', teamId: c.teamA, muted: true })
    await setTeamJingle(c.d, c.code, c.a2, cry)
    expect((await getPublicSnapshot(c.d, c.code)).jingles?.[c.teamA]).toMatchObject({ by: 'a2', muted: true })
    expect(saved).toEqual([c.teamA, c.teamA])
    // Volume propre à l'équipe : gardé si le cri est refait ; sans effet sur une équipe sans cri.
    await act({ type: 'jingleVolume', teamId: c.teamA, volume: 40 })
    await act({ type: 'jingleVolume', teamId: c.teamB, volume: 40 })
    await setTeamJingle(c.d, c.code, c.a1, cry)
    expect((await getPublicSnapshot(c.d, c.code)).jingles).toEqual({ [c.teamA]: { file: c.teamA, at: expect.any(Number), by: 'a1', muted: true, volume: 40 } })
    // Effacé par l'animateur : plus de cri, l'équipe repart de zéro.
    await act({ type: 'jingleRemove', teamId: c.teamA })
    expect((await getPublicSnapshot(c.d, c.code)).jingles).toEqual({})
    await setTeamJingle(c.d, c.code, c.a1, cry)
    expect((await getPublicSnapshot(c.d, c.code)).jingles).toEqual({ [c.teamA]: { file: c.teamA, at: expect.any(Number), by: 'a1' } })
  })

  it('refuse un faux son, un joueur sans équipe ou inconnu', async () => {
    await expect(setTeamJingle(c.d, c.code, c.a1, new ArrayBuffer(100))).rejects.toThrow('5 secondes')
    const lone = await joinGame(c.d, c.code, { nickname: 'seul' })
    await expect(setTeamJingle(c.d, c.code, lone.token, cry)).rejects.toThrow('équipe')
    await expect(setTeamJingle(c.d, c.code, 'inconnu', cry)).rejects.toThrow('introuvable')
    expect(saved).toEqual([])
  })

  it('cris et réglages suivent dans la partie suivante', async () => {
    await setTeamJingle(c.d, c.code, c.b1, cry)
    await act({ type: 'ambiance', key: 'ascenseur', on: false })
    await act({ type: 'elevatorVolume', volume: 40 })
    await act({ type: 'soundVolume', volume: 60 })
    await act({ type: 'calcPhones', on: true })
    await act({ type: 'start' })
    await act({ type: 'end' })
    const { code } = await startNextGame(c.d, c.code, quizId)
    const next = await getPublicSnapshot(c.d, code)
    expect(next.ambiance).toEqual({ ascenseur: false, ascenseurVolume: 40, volume: 60 })
    expect(next.calcPhones).toBe(true)
    expect(next.jingles).toEqual({ [next.teams[1].id]: expect.objectContaining({ file: c.teamB, by: 'b1' }) })
  })
})

describe('emoji des joueurs', () => {
  const FILES = ['doge-bonk.gif', 'pepe-ok.webp']
  const OFFERED = offeredAvatars(FILES)
  beforeEach(() => { c.d.listAvatars = async () => FILES })
  const pub = () => getPublicSnapshot(c.d, c.code)
  const avatarOf = async (token: string) => (await getPlayerSnapshot(c.d, c.code, token)).me.avatar

  it('choisi en arrivant, montré au salon, gardé en revenant', async () => {
    const z = await joinGame(c.d, c.code, { nickname: 'Zoé', avatar: 'doge-bonk.gif' })
    expect(await avatarOf(z.token)).toBe('doge-bonk.gif')
    const s = await pub()
    expect(s.unassigned.at(-1)).toBe('Zoé')
    expect(s.unassignedAvatars?.at(-1)).toBe('doge-bonk.gif')
    await joinGame(c.d, c.code, { nickname: 'Zoé', avatar: 'pepe-ok.webp', token: z.token })
    expect(await avatarOf(z.token)).toBe('doge-bonk.gif')
    await act({ type: 'assignPlayer', playerId: z.playerId, teamId: c.teamA })
    expect((await pub()).teams[0].avatars?.at(-1)).toBe('doge-bonk.gif')
    expect((await getHostSnapshot(c.d, c.code)).players.at(-1)).toMatchObject({ nickname: 'Zoé', avatar: 'doge-bonk.gif' })
  })

  it('un par personne : déjà pris, il faut en choisir un autre', async () => {
    await joinGame(c.d, c.code, { nickname: 'Zoé', avatar: 'doge-bonk.gif' })
    const before = (await pub()).unassigned.length
    await expect(joinGame(c.d, c.code, { nickname: 'Max', avatar: 'doge-bonk.gif' })).rejects.toThrow('pris')
    expect((await pub()).unassigned).toHaveLength(before)
  })

  it('sans choix ou inconnu (simulateur, vieille page) : un emoji libre', async () => {
    const all = await Promise.all([avatarOf(c.a1), avatarOf(c.a2), avatarOf(c.b1)])
    const odd = await joinGame(c.d, c.code, { nickname: 'Odd', avatar: 'https://pirate' })
    const gone = await joinGame(c.d, c.code, { nickname: 'Vieux', avatar: 'retire.gif' })
    all.push(await avatarOf(gone.token))
    const guest = await addTestPlayer(c.d, c.code, 'Invité')
    all.push(await avatarOf(odd.token), await avatarOf(guest.token))
    expect(all.every((a) => OFFERED.includes(a!))).toBe(true)
    expect(new Set(all).size).toBe(6)
  })

  it('plus d’invités que d’emojis : on partage', async () => {
    for (let i = 0; i < OFFERED.length; i++) await joinGame(c.d, c.code, { nickname: `J${i}` })
    const last = await joinGame(c.d, c.code, { nickname: 'Dernier', avatar: 'doge-bonk.gif' })
    expect(await avatarOf(last.token)).toBe('doge-bonk.gif')
  })

  it('deux invités le visent au même instant : un seul l’obtient, l’autre en reçoit un libre', async () => {
    const r = await Promise.allSettled(['x', 'y', 'z'].map((nickname) => joinGame(c.d, c.code, { nickname, avatar: 'doge-bonk.gif' })))
    const got = await Promise.all(r.flatMap((x) => (x.status === 'fulfilled' ? [avatarOf(x.value.token)] : [])))
    expect(got.filter((a) => a === 'doge-bonk.gif')).toHaveLength(1)
    expect(new Set(got).size).toBe(got.length)
  })

  it('liste des fichiers injoignable : on entre quand même, avec un classique', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    c.d.listAvatars = async () => { throw new Error('panne') }
    const z = await joinGame(c.d, c.code, { nickname: 'Zoé' })
    expect(offeredAvatars([])).toContain(await avatarOf(z.token))
    vi.restoreAllMocks()
  })

  it('bonne réponse : la télé sait qui a trouvé ; mauvaise : rien', async () => {
    await toQ1()
    await submitAnswer(c.d, c.code, c.b1, 'Zidane')
    expect((await pub()).current?.round?.winner).toBeNull()
    await submitAnswer(c.d, c.code, c.a2, ANSWER)
    expect((await pub()).current?.round?.winner).toEqual({ teamId: c.teamA, player: { nickname: 'a2', avatar: await avatarOf(c.a2) } })
  })

  it('suit le joueur dans la partie suivante', async () => {
    const avatar = await avatarOf(c.a1)
    await act({ type: 'start' })
    await act({ type: 'end' })
    const { code } = await startNextGame(c.d, c.code, quizId)
    expect((await getPlayerSnapshot(c.d, code, c.a1)).me.avatar).toBe(avatar)
  })
})
