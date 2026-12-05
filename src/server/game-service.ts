import { applyWin, initialState, reduceHost } from '@/engine/reducer'
import { canJudge } from '@/engine/duel'
import { balanceTeams } from '@/engine/team-assign'
import { applyGuess, expireTurn, turnTeamId } from '@/engine/turns'
import type { GameState, HostAction } from '@/engine/types'
import type { HostSnapshot, PlayerSnapshot, PublicSnapshot } from '@/engine/snapshot'
import { getFormat } from '@/formats/registry'
import { generateGameCode, generatePlayerToken, hashToken } from '@/lib/codes'
import { HEX_COLOR } from '@/lib/team-colors'
import { matchesAnswer } from '@/lib/matching'
import { gameTopic, hostTopic, type Broadcaster } from './broadcaster'
import { buildMetas, buildPublic, duelContext, latestTeamAnswers, nextLabelOf } from './projection'
import { CodeTakenError, type GameRow, type GameStore, type PlayerRow, type QuizItemRow } from './store'

export interface Deps { store: GameStore; broadcaster: Broadcaster }
export class NotFoundError extends Error {}
export class ValidationError extends Error {}
export type AnswerResult = 'won' | 'wrong' | 'closed' | 'too_late' | 'recorded' | 'not_your_turn'
export type HostCommand =
  | HostAction
  /** Place (ou retire, `teamId: null`) un joueur. Au salon : libre. En jeu : seulement un joueur encore sans équipe. */
  | { type: 'assignPlayer'; playerId: string; teamId: string | null }
  /** Répartit au hasard, en équilibrant, les joueurs encore sans équipe. */
  | { type: 'autoAssign' }
  /** Renomme une équipe ou change sa couleur (à tout moment). */
  | { type: 'updateTeam'; teamId: string; name?: string; color?: string }
  /** Ferme une partie abandonnée : elle quitte la liste des parties en cours, sans cérémonie. */
  | { type: 'close' }
  | { type: 'duelJudge'; ok: boolean; face?: number; expected: number }
  | { type: 'duelUndo'; expected: number }
  | { type: 'acceptAttempt'; attemptId: string }
  | { type: 'adjustScore'; teamId: string; points: number; reason: 'bonus' | 'correction' }

async function load(d: Deps, code: string): Promise<GameRow> {
  const g = await d.store.getGameByCode(code)
  if (!g) throw new NotFoundError(`Partie introuvable : ${code}`)
  return g
}

/** Met à jour l'état (toujours version+1), relance sur conflit, puis diffuse. */
async function broadcastChange(d: Deps, code: string, hostChannel: string): Promise<void> {
  const snap = await getPublicSnapshot(d, code)
  await d.broadcaster.send(gameTopic(code), 'snapshot', snap)
  await d.broadcaster.send(hostTopic(hostChannel), 'changed', { version: snap.version })
}

/** Mutation sans changement d'état (join, score) : touch atomique, jamais en conflit. */
async function touch(d: Deps, code: string): Promise<void> {
  const g = await load(d, code)
  await d.store.touchGame(g.id)
  await broadcastChange(d, code, g.hostChannel)
}

/** Changement d'état : mise à jour optimiste (jusqu'à 20 essais), puis diffusion. */
async function commit(d: Deps, code: string, fn: (g: GameRow) => Promise<GameState>): Promise<{ before: GameState; after: GameState }> {
  for (let i = 0; i < 20; i++) {
    const g = await load(d, code)
    const after = await fn(g)
    if (await d.store.updateGameState(g.id, g.version, after)) {
      await broadcastChange(d, code, g.hostChannel)
      return { before: g.state, after }
    }
  }
  throw new Error('Conflit de version persistant')
}

/** Comme `commit`, mais `fn` peut renvoyer `null` (rien à écrire) : aucune écriture ni diffusion. */
async function commitIfChanged(d: Deps, code: string, fn: (g: GameRow) => Promise<GameState | null>): Promise<boolean> {
  for (let i = 0; i < 20; i++) {
    const g = await load(d, code)
    const after = await fn(g)
    if (after === null) return false
    if (await d.store.updateGameState(g.id, g.version, after)) {
      await broadcastChange(d, code, g.hostChannel)
      return true
    }
  }
  throw new Error('Conflit de version persistant')
}

export async function createGame(d: Deps, input: { quizId: string; teams: { name: string; color: string }[] }): Promise<{ code: string }> {
  if (input.teams.length < 2 || input.teams.length > 4) throw new ValidationError('Une partie compte de 2 à 4 équipes')
  for (let i = 0; i < 11; i++) {
    const code = generateGameCode()
    try {
      await d.store.createGame({ code, quizId: input.quizId, hostChannel: generatePlayerToken(), state: initialState(), teams: input.teams })
      return { code }
    } catch (e) {
      if (!(e instanceof CodeTakenError)) throw e
    }
  }
  throw new Error('Impossible de générer un code de partie')
}

export class GameStartedError extends Error {}

/**
 * Rejoindre : le joueur arrive sans équipe, c'est l'animateur qui le place.
 * Seulement au salon ; un joueur déjà inscrit (même jeton) retrouve sa place à tout moment.
 */
export async function joinGame(d: Deps, code: string, input: { nickname: string; token?: string }) {
  const g = await load(d, code)
  const existing = input.token ? await d.store.findPlayerByTokenHash(g.id, hashToken(input.token)) : null
  if (existing && input.token) return { playerId: existing.id, teamId: existing.teamId, token: input.token }
  const nickname = input.nickname.trim()
  if (nickname.length < 1 || nickname.length > 20) throw new ValidationError('Le pseudo doit faire de 1 à 20 caractères')
  if (g.state.phase !== 'lobby') throw new GameStartedError('La partie a déjà commencé')
  const token = generatePlayerToken()
  const p = await d.store.createPlayer({ gameId: g.id, teamId: null, nickname, tokenHash: hashToken(token) })
  await touch(d, code)
  return { playerId: p.id, teamId: p.teamId, token }
}

/** Place au hasard (en équilibrant) les joueurs sans équipe ; true si au moins un a été placé. */
async function placeUnassigned(d: Deps, gameId: string): Promise<boolean> {
  const [teams, players] = await Promise.all([d.store.listTeams(gameId), d.store.listPlayers(gameId)])
  const counts = teams.map((t) => ({ id: t.id, count: players.filter((p) => p.teamId === t.id).length }))
  const placed = balanceTeams(counts, players.filter((p) => p.teamId === null).map((p) => p.id))
  for (const { playerId, teamId } of placed) await d.store.updatePlayerTeam(playerId, teamId)
  return placed.length > 0
}

async function assignPlayer(d: Deps, code: string, g: GameRow, cmd: Extract<HostCommand, { type: 'assignPlayer' }>): Promise<void> {
  const player = (await d.store.listPlayers(g.id)).find((p) => p.id === cmd.playerId)
  if (!player) throw new ValidationError('Joueur inconnu')
  if (cmd.teamId !== null && !(await d.store.listTeams(g.id)).some((t) => t.id === cmd.teamId)) throw new ValidationError('Équipe inconnue')
  if (g.state.phase === 'ended') return
  // En jeu, on ne déplace personne (les réponses d'équipe en cours resteraient à l'ancienne) : on ne fait que placer un retardataire.
  if (g.state.phase === 'playing' && (player.teamId !== null || cmd.teamId === null)) return
  if (player.teamId === cmd.teamId) return
  await d.store.updatePlayerTeam(player.id, cmd.teamId)
  await touch(d, code)
}

export async function getPublicSnapshot(d: Deps, code: string): Promise<PublicSnapshot> {
  const g = await load(d, code)
  return buildPublic(d.store, g, await d.store.getQuizItems(g.quizId))
}

export async function getPlayerSnapshot(d: Deps, code: string, token: string): Promise<PlayerSnapshot> {
  const g = await load(d, code)
  const p = await d.store.findPlayerByTokenHash(g.id, hashToken(token))
  if (!p) throw new NotFoundError('Joueur introuvable')
  const snap = await buildPublic(d.store, g, await d.store.getQuizItems(g.quizId))
  const key = g.state.round?.team ? g.state.round.key : null
  const myTeamAnswer = key && p.teamId ? ((await latestTeamAnswers(d.store, g.id, key, [p.teamId])).get(p.teamId) ?? null) : null
  return { ...snap, me: { playerId: p.id, nickname: p.nickname, teamId: p.teamId }, myTeamAnswer }
}

export async function getHostSnapshot(d: Deps, code: string): Promise<HostSnapshot> {
  const g = await load(d, code)
  const rows = await d.store.getQuizItems(g.quizId)
  const snap = await buildPublic(d.store, g, rows)
  const row = g.state.phase === 'playing' ? rows[g.state.index] : undefined
  const host = row?.question ? getFormat(row.question.format).hostView(row.question.content, g.state.step) : null
  // Manche équipe : seul compte le dernier vote de chaque équipe (une ligne par équipe, quel que soit le volume).
  const round = g.state.round
  const rawAttempts = !round ? []
    : round.team ? await d.store.latestAttemptPerTeam(g.id, round.key, snap.teams.map((t) => t.id))
    : await d.store.listAttempts(g.id, round.key, 50)
  const allPlayers = await d.store.listPlayers(g.id)
  const nicknames = new Map(allPlayers.map((p) => [p.id, p.nickname]))
  const attempts = rawAttempts.map((a) => ({ ...a, nickname: nicknames.get(a.playerId) ?? '?' }))
  const position = row ? g.state.index + 1 : 0
  let duel: HostSnapshot['duel'] = null
  const dc = round && row ? duelContext(row, g.state, snap.teams.map((t) => t.id)) : null
  if (dc && round?.key === dc.key) {
    const { cfg, content, history, status } = dc
    const faces = cfg.kind(content) === 'faces'
    duel = {
      prompt: !faces && !status.winnerTeamId && status.nextItem !== null ? cfg.prompt(content, status.nextItem) : null,
      expected: history.length,
      ...(faces
        ? { faces: Array.from({ length: cfg.itemCount(content) }, (_, index) => ({ index, name: cfg.reveal(content, index).text, cited: status.cited.includes(index) })) }
        : {}),
    }
  }
  return { ...snap, hostChannel: g.hostChannel, host, position, total: rows.length, attempts, nextLabel: nextLabelOf(rows, g.state.index), duel,
    players: allPlayers.map((p) => ({ id: p.id, nickname: p.nickname, teamId: p.teamId })) }
}

/** claimWin → points → applyWin, pour la manche ouverte courante. */
async function winRound(
  d: Deps, code: string, g: GameRow, rows: QuizItemRow[],
  win: { teamId: string; playerId: string | null; answer: string; source: 'auto' | 'host' },
): Promise<boolean> {
  const key = g.state.round!.key
  const q = rows.find((r) => r.id === key)?.question
  if (!q) return false
  if (!(await d.store.claimWin({ gameId: g.id, roundKey: key, ...win }))) return false
  await d.store.addScoreEvent({ gameId: g.id, teamId: win.teamId, points: q.points, reason: 'round', roundKey: key })
  const metas = buildMetas(rows)
  try {
    await commit(d, code, async (cur) => applyWin(cur.state, key, metas))
  } catch (e) {
    await touch(d, code) // la victoire est persistée : forcer la resynchronisation des clients
    throw e
  }
  return true
}

async function submitTurnGuess(
  d: Deps, code: string, g: GameRow, p: PlayerRow & { teamId: string }, rows: QuizItemRow[], text: string,
): Promise<AnswerResult> {
  const idx = g.state.index
  const row = rows[idx]
  const q = row?.question
  const tc = q ? getFormat(q.format).turns : undefined
  if (!q || !tc) return 'closed'
  const value = tc.parse(text)
  if (value === null) throw new ValidationError('Prix invalide')
  const seconds = tc.seconds(q.content)
  const verdict = tc.judge(q.content, value)
  const key = row.id
  const teamIds = (await d.store.listTeams(g.id)).map((t) => t.id)
  // Le résultat de la tentative qui a réellement été écrite est celui de la dernière exécution de fn.
  const nSeen = g.state.round?.turn?.n
  let outcome = 'closed' as AnswerResult
  await commitIfChanged(d, code, async (cur) => {
    const now = Date.now()
    const st = cur.state
    if (st.phase !== 'playing' || st.index !== idx || st.round?.key !== key || st.round.status !== 'open' || !st.round.turn) {
      outcome = 'closed'
      return null
    }
    const expired = expireTurn(st, now, seconds)
    if (expired !== st) {
      outcome = 'too_late'
      return expired // le tour passe, une seule fois : la relecture suivante verra la nouvelle échéance
    }
    if (turnTeamId(teamIds, idx, st.round.turn.n) !== p.teamId) {
      outcome = st.round.turn.n !== nSeen ? 'too_late' : 'not_your_turn'
      return null
    }
    outcome = verdict === 'exact' ? 'won' : 'recorded'
    return applyGuess(st, key, p.teamId, value, verdict, now, seconds)
  })
  if (outcome !== 'won' && outcome !== 'recorded') return outcome
  // Victoire : points d'abord (la manche est déjà fermée par le commit), tentative ensuite.
  if (outcome === 'won') {
    if (!(await d.store.claimWin({ gameId: g.id, roundKey: key, teamId: p.teamId, playerId: p.id, answer: text, source: 'auto' }))) return 'too_late'
    await d.store.addScoreEvent({ gameId: g.id, teamId: p.teamId, points: q.points, reason: 'round', roundKey: key })
  }
  const attempt = await d.store.insertAttempt({ gameId: g.id, roundKey: key, playerId: p.id, teamId: p.teamId, text, accepted: verdict === 'exact' })
  try {
    if (outcome === 'won') await touch(d, code)
    return outcome
  } finally {
    await d.broadcaster.send(hostTopic(g.hostChannel), 'attempt', attempt)
  }
}

/** Fait passer le tour si l'échéance est dépassée (horloge serveur) ; `false` si rien ne change. */
export async function tickGame(d: Deps, code: string): Promise<boolean> {
  const g = await load(d, code)
  const r = g.state.round
  // Appel bon marché : rien à faire sans tour ouvert à l'échéance dépassée.
  if (g.state.phase !== 'playing' || r?.status !== 'open' || !r.turn || r.turn.deadline === null || Date.now() <= r.turn.deadline) return false
  const metas = buildMetas(await d.store.getQuizItems(g.quizId))
  return commitIfChanged(d, code, async (cur) => {
    const seconds = metas[cur.state.index]?.turns?.seconds
    if (seconds === undefined) return null
    const next = expireTurn(cur.state, Date.now(), seconds)
    return next === cur.state ? null : next
  })
}

export async function submitAnswer(d: Deps, code: string, token: string, text: string): Promise<AnswerResult> {
  const g = await load(d, code)
  const found = await d.store.findPlayerByTokenHash(g.id, hashToken(token))
  if (!found) throw new NotFoundError('Joueur introuvable')
  if (found.teamId === null) throw new ValidationError('Pas encore d’équipe : l’animateur doit te placer')
  const p = { ...found, teamId: found.teamId }
  const s = g.state
  if (s.phase !== 'playing' || s.round?.status !== 'open') return 'closed'
  const rows = await d.store.getQuizItems(g.quizId)
  const q = rows[s.index]?.question
  if (s.round.turn) return submitTurnGuess(d, code, g, p, rows, text)
  if (s.round.team) {
    const tf = q ? getFormat(q.format).team : undefined
    if (!q || !tf || rows[s.index].id !== s.round.key.split('#')[0]) return 'closed'
    if (s.round.team.deadline !== null && Date.now() > s.round.team.deadline) return 'too_late'
    if (!tf.isValid(q.content, s.round.team.index, text)) throw new ValidationError('Réponse invalide')
    await d.store.insertAttempt({ gameId: g.id, roundKey: s.round.key, playerId: p.id, teamId: p.teamId, text, accepted: false })
    await touch(d, code)
    return 'recorded'
  }
  const speed = q ? getFormat(q.format).speed : undefined
  if (!q || !speed || rows[s.index].id !== s.round.key) return 'closed'
  const accepted = !speed.rejects?.(q.content, text) && matchesAnswer(text, speed.acceptedAnswers(q.content))
  const attempt = await d.store.insertAttempt({ gameId: g.id, roundKey: s.round.key, playerId: p.id, teamId: p.teamId, text, accepted })
  if (!accepted) {
    await d.broadcaster.send(hostTopic(g.hostChannel), 'attempt', attempt)
    return 'wrong'
  }
  // Réclamer la victoire d'abord (course entre équipes), diffuser la tentative ensuite.
  try {
    return (await winRound(d, code, g, rows, { teamId: p.teamId, playerId: p.id, answer: text, source: 'auto' })) ? 'won' : 'too_late'
  } finally {
    await d.broadcaster.send(hostTopic(g.hostChannel), 'attempt', attempt)
  }
}

/** Jugement ou annulation d'un duel : atomique (dans `commit`), ignoré si `expected` est périmé. */
async function duelCommand(d: Deps, code: string, g: GameRow, cmd: Extract<HostCommand, { type: 'duelJudge' | 'duelUndo' }>): Promise<void> {
  const rows = await d.store.getQuizItems(g.quizId)
  const teamIds = (await d.store.listTeams(g.id)).map((t) => t.id)
  const idx = g.state.index
  const row = rows[idx]
  let winner: string | null = null
  const changed = await commitIfChanged(d, code, async (cur) => {
    winner = null
    const st = cur.state
    const dc = duelContext(row, st, teamIds)
    if (!dc || st.phase !== 'playing' || st.index !== idx || st.round?.key !== dc.key || st.round.status !== 'open') return null
    const { cfg, content, key, history, status } = dc
    if (cmd.expected !== history.length) return null
    let next: typeof history
    if (cmd.type === 'duelUndo') {
      if (history.length === 0 || status.winnerTeamId) return null
      next = history.slice(0, -1)
    } else {
      const j = { ok: cmd.ok, ...(cmd.face !== undefined ? { face: cmd.face } : {}) }
      if (!canJudge(status, cfg.kind(content), j, cfg.itemCount(content))) return null
      next = [...history, j]
    }
    const after = duelContext(row, st, teamIds, next)!.status
    const state: GameState = { ...st, duels: { ...(st.duels ?? {}), [key]: next } }
    if (!after.winnerTeamId) return state
    winner = after.winnerTeamId
    return {
      ...state,
      scored: (st.scored ?? []).includes(key) ? st.scored : [...(st.scored ?? []), key],
      round: { ...st.round, status: 'closed' },
    }
  })
  const q = row?.question
  if (!changed || !winner || !q) return
  // Points après le commit (la manche est déjà fermée) ; claimWin garantit un seul événement.
  if (!(await d.store.claimWin({ gameId: g.id, roundKey: row.id, teamId: winner, playerId: null, answer: 'duel', source: 'host' }))) return
  await d.store.addScoreEvent({ gameId: g.id, teamId: winner, points: q.points, reason: 'round', roundKey: row.id })
  await touch(d, code)
}

export async function hostAction(d: Deps, code: string, cmd: HostCommand): Promise<void> {
  const g = await load(d, code)
  if (cmd.type === 'acceptAttempt') {
    const a = await d.store.getAttempt(cmd.attemptId)
    if (!a || a.gameId !== g.id || g.state.round?.team || g.state.round?.turn || g.state.round?.key !== a.roundKey || g.state.round.status !== 'open') return
    await winRound(d, code, g, await d.store.getQuizItems(g.quizId), { teamId: a.teamId, playerId: a.playerId, answer: a.text, source: 'host' })
    return
  }
  if (cmd.type === 'duelJudge' || cmd.type === 'duelUndo') {
    await duelCommand(d, code, g, cmd)
    return
  }
  if (cmd.type === 'assignPlayer') {
    await assignPlayer(d, code, g, cmd)
    return
  }
  if (cmd.type === 'updateTeam') {
    if (!(await d.store.listTeams(g.id)).some((t) => t.id === cmd.teamId)) throw new ValidationError('Équipe inconnue')
    const name = cmd.name?.trim()
    if (name !== undefined && (name.length < 1 || name.length > 30)) throw new ValidationError('Nom d’équipe : 1 à 30 caractères')
    if (cmd.color !== undefined && !HEX_COLOR.test(cmd.color)) throw new ValidationError('Couleur invalide')
    const patch = { ...(name !== undefined ? { name } : {}), ...(cmd.color !== undefined ? { color: cmd.color.toUpperCase() } : {}) }
    if (Object.keys(patch).length === 0) return
    await d.store.updateTeam(cmd.teamId, patch)
    await touch(d, code)
    return
  }
  if (cmd.type === 'close') {
    // Pas de recordPlayed : une partie abandonnée (ou de test) ne marque aucune question comme jouée.
    await commitIfChanged(d, code, async (cur) =>
      cur.state.phase === 'ended' ? null : { ...cur.state, phase: 'ended', closed: true, round: null, overlay: null },
    )
    return
  }
  if (cmd.type === 'autoAssign') {
    if (g.state.phase === 'lobby' && (await placeUnassigned(d, g.id))) await touch(d, code)
    return
  }
  if (cmd.type === 'start' && g.state.phase === 'lobby') {
    // Personne ne joue sans équipe : les joueurs restants sont répartis au lancement.
    await placeUnassigned(d, g.id)
  }
  if (cmd.type === 'adjustScore') {
    await d.store.addScoreEvent({ gameId: g.id, teamId: cmd.teamId, points: cmd.points, reason: cmd.reason, roundKey: null })
    await touch(d, code)
    return
  }
  const rows = await d.store.getQuizItems(g.quizId)
  const metas = buildMetas(rows)
  if (cmd.type === 'end') {
    const ids = rows.slice(0, g.state.index + 1).flatMap((r) => (r.question ? [r.question.id] : []))
    await d.store.recordPlayed(g.id, ids)
  }
  const { before, after } = await commit(d, code, async (cur) => {
    const wins = await d.store.listWins(cur.id)
    return reduceHost(
      cur.state,
      cmd,
      metas,
      new Set([...wins.map((w) => w.roundKey), ...(cur.state.scored ?? [])]),
      Date.now(),
    )
  })
  const done = new Set(before.scored ?? [])
  const fresh = (after.scored ?? []).filter((k) => !done.has(k))
  if (fresh.length === 0) return
  const teams = await d.store.listTeams(g.id)
  // Points écrits après le commit : si une écriture échoue en cours de boucle, l'animateur corrige à la main.
  for (const key of fresh) {
    const [itemId, idx] = key.split('#')
    const q = rows.find((r) => r.id === itemId)?.question
    const tf = q ? getFormat(q.format).team : undefined
    if (!q || !tf) continue
    const answers = await latestTeamAnswers(d.store, g.id, key, teams.map((t) => t.id))
    for (const t of teams) {
      const text = answers.get(t.id)
      const points = text === undefined ? 0 : tf.score(q.content, Number(idx), text) * q.points
      if (points > 0) await d.store.addScoreEvent({ gameId: g.id, teamId: t.id, points, reason: 'round', roundKey: key })
    }
  }
  await touch(d, code)
}
