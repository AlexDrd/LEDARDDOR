import { applyWin, initialState, reduceHost } from '@/engine/reducer'
import { canJudge, turnLog } from '@/engine/duel'
import { balanceTeams } from '@/engine/team-assign'
import { applyGuess, expireTurn, turnTeamId } from '@/engine/turns'
import type { GameFx, GameState, HostAction } from '@/engine/types'
import type { HostSnapshot, PlayerSnapshot, PublicSnapshot } from '@/engine/snapshot'
import { getFormat, validateQuestionContent } from '@/formats/registry'
import { PERFECT_BONUS } from '@/formats/types'
import type { DuelContent } from '@/formats/duel/definition'
import type { RefDatasets } from '@/data/reference/types'
import { loadReference } from '@/data/reference'
import { pickHarderWords } from '@/lib/generate/words'
import { calcAt, calcLevelOf } from '@/lib/generate/calculs'
import { NotEnoughError } from '@/lib/generate/random'
import { normalizeAnswer } from '@/lib/matching'
import { DUEL_TIMER_SECONDS } from '@/formats/duel/definition'
import { generateGameCode, generatePlayerToken, hashToken } from '@/lib/codes'
import { HEX_COLOR } from '@/lib/team-colors'
import { matchesAnswer } from '@/lib/matching'
import { fxTopic, gameTopic, hostTopic, type Broadcaster } from './broadcaster'
import { buildMetas, buildPublic, duelContext, latestTeamAnswers, nextLabelOf, nextTimerOf } from './projection'
import { buildOutline, withAutoProgramme, withBoards, withIntros, withProgramme } from './quiz-rows'
import { DEFAULT_WHEEL, canCallWheel, keepOf, pickSegment, wheelAfterLaunch, wheelPool, wheelScoreChanges, wheelSegments, wheelSpinMs, wheelWaitsFor, type WheelConfig } from '@/lib/wheel'
import { freeAvatar, isFree, offeredAvatars } from '@/lib/avatars'
import { HORN_GAP_MS, ambianceOn, elevatorVolume, soundVolume, wrongFxText, type AmbianceSwitch, type ReactionSlot } from '@/lib/ambiance'
import { isJingleWav } from '@/lib/jingle'
import { heldItems, heldPoints } from './held'
import { answerShown, revealAt, wheelReady } from '@/engine/moments'
import { CodeTakenError, type GameRow, type GameStore, type PlayerRow, type QuizItemRow } from './store'

export interface Deps {
  store: GameStore
  broadcaster: Broadcaster
  /** Écrans d'annonce avant chaque nouveau jeu (activés en production ; désactivés par défaut dans les tests). */
  introScreens?: boolean
  /** « Au programme » au début de chaque quiz (activé en production ; absent de l'aperçu d'une seule question). */
  autoProgramme?: boolean
  /** Mots de référence (tests) ; par défaut la base de référence. */
  reference?: Pick<RefDatasets, 'words'>
  /** Hasard du singe gêné sur les mauvaises réponses (activé en production ; absent : jamais de singe). */
  wrongFx?: () => number
  /** Questions du quiz gardées en mémoire ce temps (ms) : une question corrigée en pleine partie s'affiche après ce délai. */
  quizCacheMs?: number
  /** Fichiers d'emojis de l'organisateur (absent : les classiques seulement). */
  listAvatars?: () => Promise<string[]>
  /** Range le cri d'une équipe (fichier à son nom, remplacé à chaque enregistrement). */
  saveJingle?: (file: string, wav: ArrayBuffer) => Promise<void>
  /** Roue réglée dans l'Atelier, ou null si rien n'a été changé (absent : la roue d'origine). */
  loadWheel?: () => Promise<WheelConfig | null>
}

/** La roue telle que réglée maintenant ; illisible, la partie garde celle qu'elle a déjà. */
async function withWheel(d: Deps): Promise<(st: GameState) => GameState> {
  if (!d.loadWheel) return (st) => st
  try {
    const config = await d.loadWheel()
    return (st) => ({ ...st, wheelConfig: config ?? undefined })
  } catch (e) {
    console.warn('Réglages de la roue illisibles', e)
    return (st) => st
  }
}

const quizCache = new WeakMap<GameStore, Map<string, { at: number; rows: Promise<QuizItemRow[]> }>>()
/** Questions du quiz, gardées `d.quizCacheMs` : une action en lit plusieurs fois, et deux écrans rechargent en même temps. */
function quizItems(d: Deps, quizId: string): Promise<QuizItemRow[]> {
  const ttl = d.quizCacheMs
  if (!ttl) return d.store.getQuizItems(quizId)
  let byQuiz = quizCache.get(d.store)
  if (!byQuiz) quizCache.set(d.store, (byQuiz = new Map()))
  const hit = byQuiz.get(quizId)
  if (hit && Date.now() - hit.at < ttl) return hit.rows
  const rows = d.store.getQuizItems(quizId)
  byQuiz.set(quizId, { at: Date.now(), rows })
  rows.catch(() => byQuiz.delete(quizId))
  return rows
}

/** Éléments du quiz tels que la partie les déroule (avec les écrans d'annonce si activés). */
async function quizRows(d: Deps, quizId: string): Promise<QuizItemRow[]> {
  const rows = await quizItems(d, quizId)
  return d.introScreens ? withBoards(withIntros(withProgramme(d.autoProgramme ? withAutoProgramme(rows) : rows))) : rows
}
export class NotFoundError extends Error {}
export class ValidationError extends Error {}
export type AnswerResult = 'won' | 'wrong' | 'closed' | 'too_late' | 'recorded' | 'not_your_turn'
export type HostCommand =
  | HostAction
  /** Place (ou retire, `teamId: null`) un joueur. Au salon : libre. En jeu : seulement un joueur encore sans équipe. */
  | { type: 'assignPlayer'; playerId: string; teamId: string | null }
  /** Sortir un joueur de la partie (doublon, départ) : au salon il peut se réinscrire, ensuite non. */
  | { type: 'removePlayer'; playerId: string }
  /** Répartit au hasard, en équilibrant, les joueurs encore sans équipe. */
  | { type: 'autoAssign' }
  /** Renomme une équipe ou change sa couleur (à tout moment). */
  | { type: 'updateTeam'; teamId: string; name?: string; color?: string }
  /** Ferme une partie abandonnée : elle quitte la liste des parties en cours, sans cérémonie. */
  | { type: 'close' }
  | { type: 'duelJudge'; ok: boolean; face?: number; teamId?: string; expected: number }
  | { type: 'duelUndo'; expected: number }
  /** Chrono de 10 s (on) ou arrêt (off), pour le jugement en attente `expected`. */
  | { type: 'duelTimer'; expected: number; on: boolean }
  /** Duel orthographe : ajoute 5 mots plus difficiles à la fin (égalité). `words` = nombre de mots vu par l'animateur. */
  | { type: 'duelAddWords'; expected: number; words: number }
  | { type: 'acceptAttempt'; attemptId: string }
  | { type: 'adjustScore'; teamId: string; points: number; reason: 'bonus' | 'correction' }
  /** Roue des jokers : l'affiche pour l'équipe (sans tourner), avec les cases pas encore tirées. */
  | { type: 'wheelOpen'; teamId: string }
  /** Présente la roue avant la première question (salon compris) : pas d'équipe, elle ne se lance pas. */
  | { type: 'wheelShow' }
  /** Lance la roue affichée (`spin` = n° de la roue vue par l'animateur). */
  | { type: 'wheelSpin'; spin: number }
  /** Case Relance : remet la roue au départ, prête à être relancée (ce tirage ne compte pas comme un tour). */
  | { type: 'wheelRespin'; spin: number }
  /** Applique au score la case tirée par la roue `spin` (une seule fois). */
  | { type: 'wheelApply'; spin: number }
  | { type: 'wheelClose' }
  /** Bloque (ou rend) la roue aux téléphones des joueurs : ni l'appeler, ni la lancer, ni la ranger. */
  | { type: 'wheelLock'; locked: boolean }
  /** Retire un bonus gardé (`id` : numéro de la roue qui l'a donné). */
  | { type: 'heldRemove'; id: number }
  /** Rejoue sur la télé le son de la dernière case sortie. */
  /** Sans `case` : la dernière case sortie ; `case` : celle choisie sur la table à sons ; `null` : couper le son. */
  | { type: 'wheelSound'; case?: string | null }
  /** Rappel à l'ordre : corne de bateau et bandeau sur la télé. */
  | { type: 'horn' }
  /** Coupe ou remet les cris d'équipe, la musique d'attente ou les réactions. */
  | { type: 'ambiance'; key: AmbianceSwitch; on: boolean }
  /** Volume de la musique d'ascenseur, en %. */
  | { type: 'elevatorVolume'; volume: number }
  /** Volume de tous les sons de la télé, en %. */
  | { type: 'soundVolume'; volume: number }
  /** Calcul mental : réponses sur les téléphones (la première juste marque) ou à l'oral. */
  | { type: 'calcPhones'; on: boolean }
  /** Coupe (ou rend) le cri d'une seule équipe. */
  | { type: 'jingleMute'; teamId: string; muted: boolean }
  /** Effacer le cri d'une équipe : elle peut en refaire un. */
  | { type: 'jingleRemove'; teamId: string }
  /** Volume du cri d'une équipe, en %. */
  | { type: 'jingleVolume'; teamId: string; volume: number }

async function load(d: Deps, code: string): Promise<GameRow> {
  const g = await d.store.getGameByCode(code)
  if (!g) throw new NotFoundError(`Partie introuvable : ${code}`)
  return g
}

/**
 * Prévient les écrans qu'il y a du nouveau. Le contenu d'une diffusion n'est jamais cru (canal public) : chacun recharge
 * son instantané. On n'envoie donc que la version, sans recalculer l'écran ici (trois allers-retours à la base de gagnés).
 */
async function broadcastChange(d: Deps, code: string, hostChannel: string, version: number): Promise<void> {
  await Promise.all([
    d.broadcaster.send(gameTopic(code), 'snapshot', { version }),
    d.broadcaster.send(hostTopic(hostChannel), 'changed', { version }),
  ])
}

/** Mutation sans changement d'état (join, score) : touch atomique, jamais en conflit. */
async function touch(d: Deps, code: string): Promise<void> {
  const g = await load(d, code)
  await broadcastChange(d, code, g.hostChannel, await d.store.touchGame(g.id))
}

/** Changement d'état : mise à jour optimiste (jusqu'à 20 essais), puis diffusion. */
async function commit(d: Deps, code: string, fn: (g: GameRow) => Promise<GameState>): Promise<{ before: GameState; after: GameState }> {
  for (let i = 0; i < 20; i++) {
    const g = await load(d, code)
    const after = await fn(g)
    if (await d.store.updateGameState(g.id, g.version, after)) {
      await broadcastChange(d, code, g.hostChannel, g.version + 1)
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
      await broadcastChange(d, code, g.hostChannel, g.version + 1)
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

/**
 * Enchaîner sur un autre quiz depuis une partie terminée : mêmes équipes (noms, couleurs, ordre) et mêmes joueurs,
 * déjà placés (leur jeton reste valable). La partie terminée retient le code de la suivante : la télé et les
 * téléphones y passent d'eux-mêmes. Un second appel renvoie la même partie.
 */
export async function startNextGame(d: Deps, code: string, quizId: string): Promise<{ code: string }> {
  const g = await load(d, code)
  if (g.state.phase !== 'ended') throw new ValidationError('La partie n’est pas terminée')
  if (g.state.nextCode) return { code: g.state.nextCode }
  const teams = await d.store.listTeams(g.id)
  const created = await createGame(d, { quizId, teams: teams.map((t) => ({ name: t.name, color: t.color })) })
  const ng = await load(d, created.code)
  const fresh = await d.store.listTeams(ng.id)
  const teamOf = new Map(teams.map((t, i) => [t.id, fresh[i]?.id ?? null]))
  const avatars: Record<string, string> = {}
  for (const p of await d.store.listPlayers(g.id)) {
    const to = await d.store.createPlayer({ gameId: ng.id, teamId: p.teamId ? (teamOf.get(p.teamId) ?? null) : null, nickname: p.nickname, tokenHash: p.tokenHash })
    const avatar = g.state.avatars?.[p.id]
    if (avatar) avatars[to.id] = avatar
  }
  // Les emojis, les cris d'équipe et les réglages d'ambiance suivent dans la nouvelle partie.
  const { jingles, ambiance, calcPhones } = g.state
  if (jingles || ambiance || calcPhones || g.state.avatars) {
    const kept = Object.entries(jingles ?? {}).flatMap(([id, j]) => { const to = teamOf.get(id); return to ? [[to, j] as const] : [] })
    await commitIfChanged(d, created.code, async (cur) => ({ ...cur.state, avatars, jingles: Object.fromEntries(kept), ...(ambiance ? { ambiance } : {}), ...(calcPhones ? { calcPhones } : {}) }))
  }
  let next = created.code
  await commitIfChanged(d, code, async (cur) => {
    if (cur.state.nextCode) { next = cur.state.nextCode; return null }
    return { ...cur.state, nextCode: created.code }
  })
  return { code: next }
}

export class GameStartedError extends Error {}

/**
 * Rejoindre : le joueur arrive sans équipe, c'est l'animateur qui le place.
 * Seulement au salon ; un joueur déjà inscrit (même jeton) retrouve sa place à tout moment.
 */
export async function joinGame(d: Deps, code: string, input: { nickname: string; avatar?: string; token?: string }) {
  const g = await load(d, code)
  const existing = input.token ? await d.store.findPlayerByTokenHash(g.id, hashToken(input.token)) : null
  if (existing && input.token) return { playerId: existing.id, teamId: existing.teamId, token: input.token }
  const nickname = input.nickname.trim()
  if (nickname.length < 1 || nickname.length > 20) throw new ValidationError('Le pseudo doit faire de 1 à 20 caractères')
  if (g.state.phase !== 'lobby') throw new GameStartedError('La partie a déjà commencé')
  const offered = await listOffered(d)
  const wanted = input.avatar && offered.includes(input.avatar) ? input.avatar : undefined
  if (wanted && !isFree(wanted, takenAvatars(g.state), offered)) throw new ValidationError('Cet emoji vient d’être pris, choisis-en un autre.')
  const token = generatePlayerToken()
  const p = await d.store.createPlayer({ gameId: g.id, teamId: null, nickname, tokenHash: hashToken(token) })
  await giveAvatar(d, code, p.id, offered, wanted)
  return { playerId: p.id, teamId: p.teamId, token }
}

/** Emojis proposés ; le dossier de l'organisateur injoignable n'empêche personne d'entrer. */
export async function listOffered(d: Deps): Promise<string[]> {
  try {
    return offeredAvatars((await d.listAvatars?.()) ?? [])
  } catch (e) {
    console.warn('Emojis de l’organisateur indisponibles', e)
    return offeredAvatars([])
  }
}

const takenAvatars = (s: GameState) => Object.values(s.avatars ?? {})

/**
 * Donne son emoji au joueur et prévient les écrans. Sans choix, ou pris à l'instant par un autre : un emoji libre
 * (vérifié à l'écriture, donc jamais deux fois le même). Jamais bloquant.
 */
async function giveAvatar(d: Deps, code: string, playerId: string, offered: string[], wanted?: string): Promise<void> {
  try {
    await commitIfChanged(d, code, async (cur) => {
      const taken = takenAvatars(cur.state)
      const avatar = wanted && isFree(wanted, taken, offered) ? wanted : freeAvatar(taken, offered)
      return { ...cur.state, avatars: { ...cur.state.avatars, [playerId]: avatar } }
    })
  } catch (e) {
    console.warn('Emoji non enregistré', e)
    await touch(d, code)
  }
}

/**
 * Invité de test, pour le simulateur de l'animateur (route réservée à l'animateur) : peut entrer à tout moment
 * sauf partie terminée. En jeu, il est placé tout de suite dans l'équipe la moins remplie ; au salon, il arrive
 * sans équipe comme un vrai joueur.
 */
export async function addTestPlayer(d: Deps, code: string, nickname: string) {
  const g = await load(d, code)
  const name = nickname.trim()
  if (name.length < 1 || name.length > 20) throw new ValidationError('Le pseudo doit faire de 1 à 20 caractères')
  if (g.state.phase === 'ended') throw new GameStartedError('La partie est terminée')
  const token = generatePlayerToken()
  const p = await d.store.createPlayer({ gameId: g.id, teamId: null, nickname: name, tokenHash: hashToken(token) })
  let teamId: string | null = null
  if (g.state.phase === 'playing') {
    const [teams, players] = await Promise.all([d.store.listTeams(g.id), d.store.listPlayers(g.id)])
    const counts = teams.map((t) => ({ id: t.id, count: players.filter((x) => x.teamId === t.id).length }))
    teamId = balanceTeams(counts, [p.id])[0]?.teamId ?? null
    if (teamId) await d.store.updatePlayerTeam(p.id, teamId)
  }
  await giveAvatar(d, code, p.id, await listOffered(d))
  return { playerId: p.id, teamId, token }
}

/**
 * Simulateur : chaque équipe qui n'a pas encore voté répond au hasard (réponse plausible du format).
 * Une équipe sans joueur reçoit un invité de test. Renvoie le nombre de réponses ajoutées.
 */
export async function simulateTeamAnswers(d: Deps, code: string, rand: () => number = Math.random): Promise<number> {
  const g = await load(d, code)
  const s = g.state
  const team = s.phase === 'playing' && s.round?.status === 'open' ? s.round.team : undefined
  if (!s.round || !team) throw new ValidationError('Aucun vote d’équipe en cours')
  const rows = await quizRows(d, g.quizId)
  const q = rows[s.index]?.question
  const sample = q ? getFormat(q.format).team?.sample : undefined
  if (!q || !sample) throw new ValidationError('Ce jeu ne sait pas simuler de réponse')
  const [teams, players] = await Promise.all([d.store.listTeams(g.id), d.store.listPlayers(g.id)])
  const done = await latestTeamAnswers(d.store, g.id, s.round.key, teams.map((t) => t.id))
  let added = 0
  for (const t of teams) {
    if (done.has(t.id)) continue
    const player = players.find((p) => p.teamId === t.id)
      ?? await d.store.createPlayer({ gameId: g.id, teamId: t.id, nickname: `Robot ${t.name}`.slice(0, 20), tokenHash: hashToken(generatePlayerToken()) })
    await d.store.insertAttempt({ gameId: g.id, roundKey: s.round.key, playerId: player.id, teamId: t.id, text: sample(q.content, team.index, rand), accepted: false })
    added++
  }
  if (added) await touch(d, code)
  return added
}

/**
 * Test du Juste Prix : l'équipe qui a la main propose un prix plausible (par un de ses joueurs, ou un robot).
 * Renvoie le résultat de la proposition, comme pour un vrai joueur.
 */
export async function simulateTurnGuess(d: Deps, code: string, rand: () => number = Math.random): Promise<AnswerResult> {
  const g = await load(d, code)
  const s = g.state
  const turn = s.phase === 'playing' && s.round?.status === 'open' ? s.round.turn : undefined
  if (!s.round || !turn) throw new ValidationError('Aucune manche tour par tour en cours')
  const rows = await quizRows(d, g.quizId)
  const q = rows[s.index]?.question
  const tc = q ? getFormat(q.format).turns : undefined
  if (!q || !tc?.sample) throw new ValidationError('Ce jeu ne sait pas simuler de proposition')
  const [teams, players] = await Promise.all([d.store.listTeams(g.id), d.store.listPlayers(g.id)])
  if (teams.length === 0) throw new ValidationError('Aucune équipe')
  const teamId = turnTeamId(teams.map((t) => t.id), s.index, turn.n)
  const team = teams.find((t) => t.id === teamId)!
  const player = players.find((p) => p.teamId === teamId)
    ?? await d.store.createPlayer({ gameId: g.id, teamId, nickname: `Robot ${team.name}`.slice(0, 20), tokenHash: hashToken(generatePlayerToken()) })
  const history = (s.guesses?.[s.round.key] ?? []).map((x) => ({ value: x.value, verdict: tc.judge(q.content, x.value) }))
  return submitTurnGuess(d, code, g, { ...player, teamId }, rows, tc.sample(q.content, history, rand))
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

async function removePlayer(d: Deps, code: string, g: GameRow, playerId: string): Promise<void> {
  if (g.state.phase === 'ended') return
  // Déjà parti (double appui) : rien à faire.
  if (!(await d.store.listPlayers(g.id)).some((p) => p.id === playerId)) return
  await d.store.deletePlayer(playerId)
  // Son emoji redevient libre. L'état est toujours réécrit : c'est ce qui prévient les écrans et son téléphone.
  await commitIfChanged(d, code, async (cur) => {
    const avatars = { ...cur.state.avatars }
    delete avatars[playerId]
    return { ...cur.state, avatars }
  })
}

export async function getPublicSnapshot(d: Deps, code: string): Promise<PublicSnapshot> {
  const g = await load(d, code)
  return buildPublic(d.store, g, await quizRows(d, g.quizId))
}

export async function getPlayerSnapshot(d: Deps, code: string, token: string): Promise<PlayerSnapshot> {
  const g = await load(d, code)
  const p = await d.store.findPlayerByTokenHash(g.id, hashToken(token))
  if (!p) throw new NotFoundError('Joueur introuvable')
  const snap = await buildPublic(d.store, g, await quizRows(d, g.quizId))
  const key = g.state.round?.team ? g.state.round.key : null
  const myTeamAnswer = key && p.teamId ? ((await latestTeamAnswers(d.store, g.id, key, [p.teamId])).get(p.teamId) ?? null) : null
  return { ...snap, me: { playerId: p.id, nickname: p.nickname, teamId: p.teamId, avatar: g.state.avatars?.[p.id] }, myTeamAnswer, wheelWaitsFor: (await wheelQueue(d, g, g.state, p)).map((x) => x.nickname) }
}

/** Noms de quiz, pour l'animateur. Simple repère : illisible, la soirée continue sans. */
export async function quizTitles(d: Deps, quizIds: string[]): Promise<Record<string, string>> {
  try {
    return await d.store.getQuizTitles(quizIds)
  } catch (e) {
    console.warn('Nom du quiz illisible', e)
    return {}
  }
}

export async function getHostSnapshot(d: Deps, code: string): Promise<HostSnapshot> {
  const g = await load(d, code)
  const rows = await quizRows(d, g.quizId)
  const snap = await buildPublic(d.store, g, rows)
  const row = g.state.phase === 'playing' ? rows[g.state.index] : undefined
  const host = row?.question ? getFormat(row.question.format).hostView(row.question.content, g.state.step) : null
  // Manche équipe : seul compte le dernier vote de chaque équipe (une ligne par équipe, quel que soit le volume).
  const round = g.state.round
  const rawAttempts = !round ? []
    : round.team ? await d.store.latestAttemptPerTeam(g.id, round.key, snap.teams.map((t) => t.id))
    : await d.store.listAttempts(g.id, round.key, 50)
  const [allPlayers, titles] = await Promise.all([d.store.listPlayers(g.id), quizTitles(d, [g.quizId])])
  const nicknames = new Map(allPlayers.map((p) => [p.id, p.nickname]))
  const attempts = rawAttempts.map((a) => ({ ...a, nickname: nicknames.get(a.playerId) ?? '?' }))
  const position = row ? g.state.index + 1 : 0
  let duel: HostSnapshot['duel'] = null
  const dc = round && row ? duelContext(row, g.state, snap.teams.map((t) => t.id)) : null
  if (dc && round?.key === dc.key) {
    const { cfg, content, history, status } = dc
    const faces = cfg.kind(content) === 'faces'
    duel = {
      kind: cfg.kind(content),
      prompt: !faces && !status.winnerTeamId && status.nextItem !== null ? cfg.prompt(content, status.nextItem) : null,
      expected: history.length,
      ...(faces
        ? {
            faces: Array.from({ length: cfg.itemCount(content) }, (_, index) => ({ index, name: cfg.reveal(content, index).text, cited: status.cited.includes(index) })),
            lastFace: history.length > 0 && history[history.length - 1].ok ? (history[history.length - 1].face ?? null) : null,
          }
        : {}),
      // Course : nombre de calculs (garde du bouton « calcul décisif »).
      ...(cfg.kind(content) === 'race' ? { words: cfg.itemCount(content) } : {}),
      ...(cfg.kind(content) === 'list'
        ? {
            words: cfg.itemCount(content),
            played: turnLog(snap.teams.map((t) => t.id), g.state.index, dc.lives, 'list', cfg.itemCount(content), history)
              .map((e, i) => ({ text: cfg.reveal(content, i).text, ...e })),
            hint: status.nextItem === null ? null : (cfg.hint?.(content, status.nextItem) ?? null),
            upcoming: status.nextItem === null ? []
              : Array.from({ length: Math.max(0, Math.min(3, cfg.itemCount(content) - status.nextItem - 1)) }, (_, k) => cfg.reveal(content, status.nextItem! + 1 + k).text),
          }
        : {}),
    }
  }
  const wins = await d.store.listWins(g.id)
  const nextTimer = nextTimerOf(g.state, buildMetas(rows), new Set([...wins.map((w) => w.roundKey), ...(g.state.scored ?? [])]), Date.now())
  return { ...snap, hostChannel: g.hostChannel, quizTitle: titles[g.quizId] ?? null, host, position, total: rows.length, attempts, roundKey: round?.key ?? null, nextLabel: nextLabelOf(rows, g.state.index), nextTimer, duel,
    outline: buildOutline(rows), furthest: Math.max(g.state.furthest ?? -1, g.state.index),
    ...(wheelComesNext(g.state, rows) ? { nextWheel: true as const } : {}),
    players: allPlayers.map((p) => ({ id: p.id, nickname: p.nickname, teamId: p.teamId, avatar: g.state.avatars?.[p.id] })) }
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
  await d.store.addScoreEvent({ gameId: g.id, teamId: win.teamId, points: heldPoints(g.state, key, win.teamId, q.points), reason: 'round', roundKey: key })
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
    const next = applyGuess(st, key, p.teamId, value, verdict, now, seconds, tc.revealStep)
    const wild = d.wrongFx ? tc.wild?.(q.content, value) ?? null : null
    return wild === null ? next : withWrong(next, { at: now, teamId: p.teamId, text: wild, random: true })
  })
  if (outcome !== 'won' && outcome !== 'recorded') return outcome
  // Victoire : points d'abord (la manche est déjà fermée par le commit), tentative ensuite.
  if (outcome === 'won') {
    if (!(await d.store.claimWin({ gameId: g.id, roundKey: key, teamId: p.teamId, playerId: p.id, answer: text, source: 'auto' }))) return 'too_late'
    await d.store.addScoreEvent({ gameId: g.id, teamId: p.teamId, points: heldPoints(g.state, key, p.teamId, q.points), reason: 'round', roundKey: key })
  }
  const attempt = await d.store.insertAttempt({ gameId: g.id, roundKey: key, playerId: p.id, teamId: p.teamId, text, accepted: verdict === 'exact' })
  try {
    if (outcome === 'won') await touch(d, code)
    return outcome
  } finally {
    await d.broadcaster.send(hostTopic(g.hostChannel), 'attempt', attempt)
  }
}

/** Échéance dépassée (horloge serveur) : fait passer le tour, ou affiche la réponse d'un vote d'équipe ; `false` si rien ne change. */
export async function tickGame(d: Deps, code: string): Promise<boolean> {
  const g = await load(d, code)
  const r = g.state.round
  const reveal = revealAt(g.state)
  if (reveal !== null && Date.now() >= reveal) {
    const q = (await quizRows(d, g.quizId))[g.state.index]?.question
    if (!q || !getFormat(q.format).team?.autoReveal) return false
    // Plusieurs écrans préviennent en même temps : `nextFrom` n'avance qu'une fois.
    await hostAction(d, code, { type: 'nextFrom', index: g.state.index, step: g.state.step })
    return true
  }
  // Appel bon marché : rien à faire sans tour ouvert à l'échéance dépassée.
  if (g.state.phase !== 'playing' || r?.status !== 'open' || !r.turn || r.turn.deadline === null || Date.now() <= r.turn.deadline) return false
  const metas = buildMetas(await quizRows(d, g.quizId))
  return commitIfChanged(d, code, async (cur) => {
    const seconds = metas[cur.state.index]?.turns?.seconds
    if (seconds === undefined) return null
    const next = expireTurn(cur.state, Date.now(), seconds)
    return next === cur.state ? null : next
  })
}

/**
 * Calcul mental sur téléphone : la première bonne réponse marque le point (même jugement que le bouton de l'animateur).
 * `n` : jugements déjà rendus, vus par le joueur ; périmé, il répondait au calcul d'avant.
 */
async function submitDuelAnswer(d: Deps, code: string, g: GameRow, p: PlayerRow & { teamId: string }, rows: QuizItemRow[], text: string, n?: number): Promise<AnswerResult> {
  const dc = duelContext(rows[g.state.index], g.state, (await d.store.listTeams(g.id)).map((t) => t.id))
  if (!g.state.calcPhones || !dc?.cfg.accepts || dc.cfg.kind(dc.content) !== 'race' || g.state.round?.key !== dc.key || dc.status.nextItem === null) return 'closed'
  const expected = dc.history.length
  if (n !== undefined && n !== expected) return 'too_late'
  const accepted = dc.cfg.accepts(dc.content, dc.status.nextItem, text)
  const attempt = await d.store.insertAttempt({ gameId: g.id, roundKey: dc.key, playerId: p.id, teamId: p.teamId, text, accepted })
  try {
    if (!accepted) return 'wrong'
    return (await duelCommand(d, code, g, { type: 'duelJudge', ok: true, teamId: p.teamId, expected }, { id: p.id, text })) ? 'won' : 'too_late'
  } finally {
    await d.broadcaster.send(hostTopic(g.hostChannel), 'attempt', attempt)
  }
}

/** `n` : calcul mental seulement (voir `submitDuelAnswer`). */
export async function submitAnswer(d: Deps, code: string, token: string, text: string, n?: number): Promise<AnswerResult> {
  const g = await load(d, code)
  const found = await d.store.findPlayerByTokenHash(g.id, hashToken(token))
  if (!found) throw new NotFoundError('Joueur introuvable')
  if (found.teamId === null) throw new ValidationError('Pas encore d’équipe : l’animateur doit te placer')
  const p = { ...found, teamId: found.teamId }
  const s = g.state
  if (s.phase !== 'playing' || s.round?.status !== 'open') return 'closed'
  const rows = await quizRows(d, g.quizId)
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
  if (q && getFormat(q.format).duel) return submitDuelAnswer(d, code, g, p, rows, text, n)
  const speed = q ? getFormat(q.format).speed : undefined
  if (!q || !speed || rows[s.index].id !== s.round.key) return 'closed'
  const accepted = matchesAnswer(text, speed.acceptedAnswers(q.content), { anyOrder: speed.anyOrder })
  const attempt = await d.store.insertAttempt({ gameId: g.id, roundKey: s.round.key, playerId: p.id, teamId: p.teamId, text, accepted })
  if (!accepted) {
    await Promise.all([
      d.broadcaster.send(hostTopic(g.hostChannel), 'attempt', attempt),
      // La télé sait que la salle répond (musique d'attente) ; le texte, lui, ne sort pas.
      d.broadcaster.send(fxTopic(code), 'answer', {}),
    ])
    await maybeShowWrong(d, code, g, { teamId: p.teamId, text, accepted: speed.acceptedAnswers(q.content), always: speed.wrongEverywhere, gapMs: speed.wrongGapMs })
    return 'wrong'
  }
  // Réclamer la victoire d'abord (course entre équipes), diffuser la tentative ensuite.
  try {
    return (await winRound(d, code, g, rows, { teamId: p.teamId, playerId: p.id, answer: text, source: 'auto' })) ? 'won' : 'too_late'
  } finally {
    await d.broadcaster.send(hostTopic(g.hostChannel), 'attempt', attempt)
  }
}

/** Le singe choqué suivant. */
const withWrong = (st: GameState, w: Omit<NonNullable<GameFx['wrong']>, 'n'>): GameState =>
  ({ ...st, fx: { ...st.fx, wrong: { n: (st.fx?.wrong?.n ?? 0) + 1, ...w } } })

/** De temps en temps (`always` : à chaque fois, sur tout l'écran), montre la mauvaise réponse à la télé avec le singe gêné. Décoratif : un échec ne gêne jamais la réponse. */
async function maybeShowWrong(d: Deps, code: string, g: GameRow, a: { teamId: string; text: string; accepted: string[]; always?: boolean; gapMs?: number }): Promise<void> {
  if (!d.wrongFx) return
  const key = g.state.round?.key
  // Tiré une seule fois par réponse (une reprise sur conflit ne retente pas sa chance).
  const draw = d.wrongFx()
  if (wrongFxText({ ...a, draw, lastAt: g.state.fx?.wrong?.at, now: Date.now() }) === null) return
  try {
    await commitIfChanged(d, code, async (cur) => {
      const st = cur.state
      if (st.phase !== 'playing' || st.round?.key !== key || st.round?.status !== 'open') return null
      const at = Date.now()
      const text = wrongFxText({ ...a, draw, lastAt: st.fx?.wrong?.at, now: at })
      if (text === null) return null
      return withWrong(st, { at, teamId: a.teamId, text, ...(a.always ? { everywhere: true } : {}) })
    })
  } catch (e) {
    console.warn('Singe gêné non affiché', e)
  }
}

/**
 * Jugement ou annulation d'un duel : atomique (dans `commit`), ignoré (`false`) si `expected` est périmé.
 * `by` : le joueur dont la réponse au téléphone vaut jugement (absent : l'animateur).
 */
async function duelCommand(
  d: Deps, code: string, g: GameRow, cmd: Extract<HostCommand, { type: 'duelJudge' | 'duelUndo' | 'duelTimer' }>, by?: { id: string; text: string },
): Promise<boolean> {
  const rows = await quizRows(d, g.quizId)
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
    if (cmd.type === 'duelTimer') {
      if (status.winnerTeamId) return null
      if (!cmd.on) return st.duelTimer ? { ...st, duelTimer: undefined } : null
      return { ...st, duelTimer: { key, expected: history.length, deadline: Date.now() + DUEL_TIMER_SECONDS * 1000 } }
    }
    let next: typeof history
    if (cmd.type === 'duelUndo') {
      if (history.length === 0 || status.winnerTeamId) return null
      next = history.slice(0, -1)
    } else {
      const j = { ok: cmd.ok, ...(cmd.face !== undefined ? { face: cmd.face } : {}), ...(cmd.teamId !== undefined ? { teamId: cmd.teamId } : {}), ...(by ? { playerId: by.id } : {}) }
      if (!canJudge(status, cfg.kind(content), j, cfg.itemCount(content))) return null
      next = [...history, j]
    }
    const after = duelContext(row, st, teamIds, next)!.status
    // Tout jugement (ou annulation) arrête le chrono en cours.
    const state: GameState = { ...st, duels: { ...(st.duels ?? {}), [key]: next }, duelTimer: undefined }
    if (!after.winnerTeamId) return state
    winner = after.winnerTeamId
    return {
      ...state,
      scored: (st.scored ?? []).includes(key) ? st.scored : [...(st.scored ?? []), key],
      round: { ...st.round, status: 'closed' },
    }
  })
  const q = row?.question
  if (!changed || !winner || !q) return changed
  // Points après le commit (la manche est déjà fermée) ; claimWin garantit un seul événement.
  if (!(await d.store.claimWin({ gameId: g.id, roundKey: row.id, teamId: winner, playerId: by?.id ?? null, answer: by?.text ?? 'duel', source: by ? 'auto' : 'host' }))) return changed
  await d.store.addScoreEvent({ gameId: g.id, teamId: winner, points: heldPoints(g.state, row.id, winner, q.points), reason: 'round', roundKey: row.id })
  await touch(d, code)
  return changed
}

/** Mots d'un duel orthographe : 60 au plus (limite du format). */
const MAX_DUEL_WORDS = 60
const ADD_WORDS = 5

/**
 * Égalité au duel orthographe : ajoute jusqu'à 5 mots plus difficiles que le dernier, à la fin de la liste
 * (l'historique des jugements reste valide). Les mots restent ensuite dans la question.
 */
async function addDuelWords(d: Deps, code: string, g: GameRow, cmd: Extract<HostCommand, { type: 'duelAddWords' }>): Promise<void> {
  const rows = await quizRows(d, g.quizId)
  const st = g.state
  const row = rows[st.index]
  const q = row?.question
  const c = q?.content as DuelContent | undefined
  if (!q || q.format !== 'duel' || (c?.variant !== 'orthographe' && c?.variant !== 'calcul')) return
  const teamIds = (await d.store.listTeams(g.id)).map((t) => t.id)
  const dc = duelContext(row, st, teamIds)
  if (!dc || st.phase !== 'playing' || st.round?.key !== dc.key || st.round.status !== 'open' || dc.status.winnerTeamId) return
  if (c.variant === 'calcul') {
    // Calcul mental, égalité une fois les calculs épuisés : un calcul décisif, du niveau du dernier.
    if (cmd.expected !== dc.history.length || cmd.words !== c.calcs.length || !dc.status.exhausted) return
    if (c.calcs.length >= MAX_DUEL_WORDS) throw new ValidationError('Plus de calculs possibles (60 au plus).')
    const level = calcLevelOf(c.calcs[c.calcs.length - 1]?.q ?? '') ?? 'mixtes'
    const extra = calcAt(level, new Set(c.calcs.map((x) => x.q)), Math.random)
    const next: DuelContent = { ...c, calcs: [...c.calcs, extra] }
    if (!validateQuestionContent('duel', next).ok) throw new ValidationError('Calcul invalide.')
    await d.store.updateQuestionContent(q.id, next)
    await touch(d, code)
    return
  }
  if (cmd.expected !== dc.history.length || cmd.words !== c.words.length) return
  const room = MAX_DUEL_WORDS - c.words.length
  if (room <= 0) throw new ValidationError('Plus de mots disponibles (60 au plus).')
  const ref = (d.reference ?? loadReference()).words
  const last = normalizeAnswer(c.words[c.words.length - 1] ?? '')
  const fromLevel = ref.find((w) => normalizeAnswer(w.word) === last)?.level ?? 5
  let added
  try {
    added = pickHarderWords(ref, { fromLevel, count: Math.min(ADD_WORDS, room), exclude: new Set(c.words.map(normalizeAnswer)) }, Math.random)
  } catch (e) {
    if (e instanceof NotEnoughError) throw new ValidationError('Plus de mots disponibles.')
    throw e
  }
  const defs = c.words.map((_, i) => c.defs?.[i] ?? '')
  const next: DuelContent = { ...c, words: [...c.words, ...added.map((w) => w.word)], defs: [...defs, ...added.map((w) => w.def)] }
  if (!validateQuestionContent('duel', next).ok) throw new ValidationError('Mots invalides.')
  await d.store.updateQuestionContent(q.id, next)
  await touch(d, code)
}

const WHEEL_SETTLE_MS = 1000
/** « Au programme », tous les jeux présentés. */
const programmeDone = (s: GameState, rows: QuizItemRow[]): boolean => {
  const programme = s.phase === 'playing' ? rows[s.index]?.programme : undefined
  return !!programme && s.step >= programme.length
}
/** Fin du programme : « Suivant » présente la roue, une seule fois. */
const wheelComesNext = (s: GameState, rows: QuizItemRow[]): boolean => programmeDone(s, rows) && !s.wheel && s.wheelPresentedAt === undefined

type WheelCmd = Extract<HostCommand, { type: 'wheelOpen' | 'wheelShow' | 'wheelSpin' | 'wheelRespin' | 'wheelApply' | 'wheelClose' }>

/** Chacun son tour : coéquipiers qui lancent la roue avant ce joueur. Une relance continue le même tour : ouverte à toute l'équipe. */
async function wheelQueue(d: Deps, g: GameRow, st: GameState, p: PlayerRow): Promise<PlayerRow[]> {
  if (!p.teamId || st.wheel?.respin || !(st.wheelConfig ?? DEFAULT_WHEEL).oneEach || !st.wheelLaunched?.includes(p.id)) return []
  const team = (await d.store.listPlayers(g.id)).filter((x) => x.teamId === p.teamId)
  const first = wheelWaitsFor(st.wheelLaunched, p.id, team.map((x) => x.id))
  return team.filter((x) => first.includes(x.id))
}

/** Nouvel état après une commande de roue (null : rien à faire). Le tirage se fait ici, au serveur : tous les écrans voient la même case. */
export function wheelReduce(st: GameState, cmd: Exclude<WheelCmd, { type: 'wheelApply' }>, now: number, rand: () => number = Math.random, by?: string): GameState | null {
  const w = st.wheel
  const config = st.wheelConfig ?? DEFAULT_WHEEL
  const segments = wheelSegments(config)
  if (cmd.type === 'wheelClose') return w ? { ...st, wheel: undefined } : null
  if (cmd.type === 'wheelOpen') {
    if (st.phase !== 'playing') throw new ValidationError('La roue tourne pendant la partie')
    const { pool, drawn } = wheelPool(config, st.wheelDrawn)
    const spin = Math.max(w?.spin ?? 0, st.wheelCount ?? 0) + 1
    return { ...st, wheelDrawn: drawn, wheelCount: spin, wheel: { spin, teamId: cmd.teamId, pool, segment: null, startedAt: null } }
  }
  if (cmd.type === 'wheelShow') {
    if (st.phase === 'ended' || w) return null
    const spin = (st.wheelCount ?? 0) + 1
    return { ...st, ...(st.phase === 'playing' ? { wheelPresentedAt: now } : {}), wheelCount: spin, wheel: { spin, teamId: '', pool: wheelPool(config, st.wheelDrawn).pool, segment: null, startedAt: null, show: true } }
  }
  if (!w || w.spin !== cmd.spin || w.show) return null
  if (cmd.type === 'wheelSpin') {
    if (w.segment !== null || w.pool.length === 0) return null
    const segment = w.pool[pickSegment(rand, w.pool.length)]
    const spins = st.wheelSpins ?? {}
    return {
      ...st,
      // Une case tirée quitte la roue pour le reste de la partie (celle-ci la montre encore jusqu'à ce qu'on la range).
      wheelDrawn: [...(st.wheelDrawn ?? []), segments[segment].id],
      wheelLast: segments[segment].case,
      wheel: { ...w, segment, startedAt: now, ...(by ? { by } : {}) },
      wheelSpins: w.respin ? spins : { ...spins, [w.teamId]: (spins[w.teamId] ?? 0) + 1 },
    }
  }
  // Relance : seulement sur une case Relance tirée ; la roue revient, prête à tourner (cette case y reste).
  const landed = w.segment === null ? undefined : segments[w.segment]
  if (landed?.effect.kind !== 'respin') return null
  const { pool, drawn } = wheelPool(config, st.wheelDrawn)
  return { ...st, wheelDrawn: drawn, wheelCount: w.spin + 1, wheel: { spin: w.spin + 1, teamId: w.teamId, pool, segment: null, startedAt: null, respin: true } }
}

/**
 * La roue depuis le téléphone d'un joueur, toujours pour son équipe : la faire venir sur l'annonce d'un jeu (`open`),
 * la lancer (`spin`), la ranger sans la lancer (`close`, aucun tour perdu), ou la relancer tout de suite quand elle s'est arrêtée
 * sur une case Relance (`respin` : remise et lancée d'un seul appui, sans coûter de tour). Le premier qui appuie décide.
 * `false` : pas le moment, trop tard, ou roue bloquée par l'animateur (qui garde ses propres boutons).
 */
export async function playerWheel(d: Deps, code: string, token: string, spin: number, choice: 'open' | 'spin' | 'close' | 'respin'): Promise<boolean> {
  const g = await load(d, code)
  const p = await d.store.findPlayerByTokenHash(g.id, hashToken(token))
  if (!p) throw new NotFoundError('Joueur introuvable')
  const teamId = p.teamId
  const rows = choice === 'open' ? await quizRows(d, g.quizId) : []
  const fresh = choice === 'open' ? await withWheel(d) : (st: GameState) => st
  return commitIfChanged(d, code, async (cur) => {
    const st = fresh(cur.state)
    if (st.wheelLocked) return null
    if (choice === 'open') {
      if (!teamId || !canCallWheel({ phase: st.phase, wheel: st.wheel, ready: wheelReady(st, rows), locked: false, used: st.wheelSpins?.[teamId] ?? 0, spins: (st.wheelConfig ?? DEFAULT_WHEEL).spins, current: rows[st.index] ?? null })) return null
      const next = wheelReduce(st, { type: 'wheelOpen', teamId }, Date.now())
      return next?.wheel ? { ...next, wheel: { ...next.wheel, calledBy: p.nickname } } : null
    }
    if (st.phase !== 'playing' || !st.wheel || st.wheel.show) return null
    if (st.wheel.teamId !== p.teamId) throw new ValidationError('La roue est pour une autre équipe')
    if (choice === 'respin') {
      // Seulement une fois la roue arrêtée (une petite marge pour l'horloge du téléphone).
      const w = st.wheel
      if (w.spin !== spin || w.startedAt === null || Date.now() < w.startedAt + wheelSpinMs(st.wheelConfig ?? DEFAULT_WHEEL) - 500) return null
      const back = wheelReduce(st, { type: 'wheelRespin', spin }, Date.now())
      return back?.wheel ? wheelReduce(back, { type: 'wheelSpin', spin: back.wheel.spin }, Date.now(), Math.random, p.nickname) : null
    }
    if (choice === 'spin') {
      if ((await wheelQueue(d, g, st, p)).length > 0) return null
      const next = wheelReduce(st, { type: 'wheelSpin', spin }, Date.now(), Math.random, p.nickname)
      if (!next || st.wheel.respin) return next
      const members = (await d.store.listPlayers(g.id)).filter((x) => x.teamId === p.teamId).map((x) => x.id)
      return { ...next, wheelLaunched: wheelAfterLaunch(st.wheelLaunched ?? [], p.id, members) }
    }
    // Une roue lancée ne se range plus d'un téléphone : on assume.
    return st.wheel.spin === spin && st.wheel.segment === null ? { ...st, wheel: undefined } : null
  })
}

/**
 * Réactions d'un joueur, seulement une fois la réponse tombée : diffusées à la télé, jamais enregistrées.
 * Anonymes : ni pseudo ni équipe, juste une marque (tirée de son jeton secret) pour compter combien de personnes choisissent la même.
 */
export async function sendReaction(d: Deps, code: string, token: string, taps: { reaction: ReactionSlot; n: number }[]): Promise<boolean> {
  const g = await load(d, code)
  const p = await d.store.findPlayerByTokenHash(g.id, hashToken(token))
  if (!p) throw new NotFoundError('Joueur introuvable')
  if (!p.teamId || !ambianceOn(g.state.ambiance, 'reactions')) return false
  const row = g.state.phase === 'playing' ? (await quizRows(d, g.quizId))[g.state.index] : undefined
  if (!answerShown(g.state, row ? buildMetas([row])[0] : undefined)) return false
  await d.broadcaster.send(fxTopic(code), 'reaction', { who: hashToken(`reaction:${token}`).slice(0, 10), taps })
  return true
}

/** Enregistre le cri de l'équipe du joueur (le dernier enregistré remplace le précédent). */
export async function setTeamJingle(d: Deps, code: string, token: string, wav: ArrayBuffer): Promise<void> {
  const g = await load(d, code)
  const p = await d.store.findPlayerByTokenHash(g.id, hashToken(token))
  if (!p) throw new NotFoundError('Joueur introuvable')
  const teamId = p.teamId
  if (!teamId) throw new ValidationError('Pas encore d’équipe : l’animateur doit te placer')
  if (g.state.phase === 'ended') throw new ValidationError('La partie est terminée')
  if (!isJingleWav(wav)) throw new ValidationError('Son refusé : 5 secondes au plus.')
  if (!d.saveJingle) throw new Error('Rangement des cris absent')
  await d.saveJingle(teamId, wav)
  await commitIfChanged(d, code, async (cur) => {
    const old = cur.state.jingles?.[teamId]
    // Un cri coupé ou baissé par l'animateur le reste, même réenregistré.
    const jingle = { file: teamId, at: Date.now(), by: p.nickname, ...(old?.muted ? { muted: true } : {}), ...(old?.volume !== undefined ? { volume: old.volume } : {}) }
    return { ...cur.state, jingles: { ...cur.state.jingles, [teamId]: jingle } }
  })
}

async function wheelCommand(d: Deps, code: string, g: GameRow, cmd: WheelCmd): Promise<void> {
  if (cmd.type === 'wheelOpen' && !(await d.store.listTeams(g.id)).some((t) => t.id === cmd.teamId)) throw new ValidationError('Équipe inconnue')
  if (cmd.type === 'wheelApply') {
    await applyWheel(d, code, g, cmd.spin)
    return
  }
  // Une case tirée mais pas encore comptée (télécommande fermée pendant la rotation) l'est avant de ranger la roue.
  if ((cmd.type === 'wheelClose' || cmd.type === 'wheelOpen') && g.state.wheel) await applyWheel(d, code, g, g.state.wheel.spin)
  const fresh = cmd.type === 'wheelOpen' || cmd.type === 'wheelShow' ? await withWheel(d) : (st: GameState) => st
  await commitIfChanged(d, code, async (cur) => wheelReduce(fresh(cur.state), cmd, Date.now()))
}

/**
 * Compte les points de la case tirée (ou range le bonus qu'elle donne pour plus tard) par la roue `spin` : l'appli compte, l'animateur corrige à la main au besoin.
 * Marquée dans l'état d'abord (une seule fois, même en double envoi), points ensuite.
 */
async function applyWheel(d: Deps, code: string, g: GameRow, spin: number): Promise<void> {
  let applied: NonNullable<GameState['wheel']> | null = null
  let config = DEFAULT_WHEEL
  const rows = await quizRows(d, g.quizId)
  await commitIfChanged(d, code, async (cur) => {
    const w = cur.state.wheel
    if (!w || w.spin !== spin || w.segment === null || w.applied) return null
    applied = w
    config = cur.state.wheelConfig ?? DEFAULT_WHEEL
    const seg = wheelSegments(config)[w.segment]
    const keep = seg ? keepOf(seg.case, seg.effect) : null
    // Bonus gardé : il attend son jeu, et s'affiche sur les téléphones de l'équipe.
    const held = keep ? [...(cur.state.held ?? []), { id: spin, teamId: w.teamId, keep, case: seg.case, label: seg.label, emoji: seg.emoji, items: heldItems(rows, cur.state.index, keep) }] : cur.state.held
    return { ...cur.state, wheel: { ...w, applied: true }, ...(held ? { held } : {}) }
  })
  const w = applied as NonNullable<GameState['wheel']> | null
  const segment = w && w.segment !== null ? wheelSegments(config)[w.segment] : undefined
  if (!w || !segment) return
  const scores = (await buildPublic(d.store, g, [])).teams.map((t) => ({ id: t.id, score: t.score }))
  for (const c of wheelScoreChanges(segment, w.teamId, scores)) {
    await d.store.addScoreEvent({ gameId: g.id, teamId: c.teamId, points: c.points, reason: c.points >= 0 ? 'bonus' : 'correction', roundKey: null })
  }
  await touch(d, code)
}

export async function hostAction(d: Deps, code: string, cmd: HostCommand): Promise<void> {
  const g = await load(d, code)
  if (cmd.type === 'acceptAttempt') {
    const a = await d.store.getAttempt(cmd.attemptId)
    if (!a || a.gameId !== g.id || g.state.round?.team || g.state.round?.turn || g.state.round?.key !== a.roundKey || g.state.round.status !== 'open') return
    const rows = await quizRows(d, g.quizId)
    // Un duel se gagne aux jugements : valider un essai fermerait la manche d'un coup.
    const format = rows[g.state.index]?.question?.format
    if (format && getFormat(format).duel) return
    await winRound(d, code, g, rows, { teamId: a.teamId, playerId: a.playerId, answer: a.text, source: 'host' })
    return
  }
  if (cmd.type === 'duelJudge' || cmd.type === 'duelUndo' || cmd.type === 'duelTimer') {
    await duelCommand(d, code, g, cmd)
    return
  }
  if (cmd.type === 'duelAddWords') {
    await addDuelWords(d, code, g, cmd)
    return
  }
  if (cmd.type === 'assignPlayer') {
    await assignPlayer(d, code, g, cmd)
    return
  }
  if (cmd.type === 'removePlayer') {
    await removePlayer(d, code, g, cmd.playerId)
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
  if (cmd.type === 'wheelOpen' || cmd.type === 'wheelShow' || cmd.type === 'wheelSpin' || cmd.type === 'wheelRespin' || cmd.type === 'wheelApply' || cmd.type === 'wheelClose') {
    await wheelCommand(d, code, g, cmd)
    return
  }
  if (cmd.type === 'heldRemove') {
    await commitIfChanged(d, code, async (cur) =>
      cur.state.held?.some((h) => h.id === cmd.id) ? { ...cur.state, held: cur.state.held.filter((h) => h.id !== cmd.id) } : null)
    return
  }
  if (cmd.type === 'wheelLock') {
    await commitIfChanged(d, code, async (cur) => (!!cur.state.wheelLocked === cmd.locked ? null : { ...cur.state, wheelLocked: cmd.locked }))
    return
  }
  if (cmd.type === 'ambiance') {
    await commitIfChanged(d, code, async (cur) =>
      ambianceOn(cur.state.ambiance, cmd.key) === cmd.on ? null : { ...cur.state, ambiance: { ...cur.state.ambiance, [cmd.key]: cmd.on } })
    return
  }
  if (cmd.type === 'soundVolume') {
    await commitIfChanged(d, code, async (cur) =>
      soundVolume(cur.state.ambiance) === cmd.volume ? null : { ...cur.state, ambiance: { ...cur.state.ambiance, volume: cmd.volume } })
    return
  }
  if (cmd.type === 'elevatorVolume') {
    await commitIfChanged(d, code, async (cur) =>
      elevatorVolume(cur.state.ambiance) === cmd.volume ? null : { ...cur.state, ambiance: { ...cur.state.ambiance, ascenseurVolume: cmd.volume } })
    return
  }
  if (cmd.type === 'calcPhones') {
    await commitIfChanged(d, code, async (cur) => (!!cur.state.calcPhones === cmd.on ? null : { ...cur.state, calcPhones: cmd.on }))
    return
  }
  if (cmd.type === 'jingleRemove') {
    await commitIfChanged(d, code, async (cur) => {
      if (!cur.state.jingles?.[cmd.teamId]) return null
      const jingles = { ...cur.state.jingles }
      delete jingles[cmd.teamId]
      return { ...cur.state, jingles }
    })
    return
  }
  if (cmd.type === 'jingleVolume') {
    await commitIfChanged(d, code, async (cur) => {
      const jingle = cur.state.jingles?.[cmd.teamId]
      if (!jingle || (jingle.volume ?? 100) === cmd.volume) return null
      return { ...cur.state, jingles: { ...cur.state.jingles, [cmd.teamId]: { ...jingle, volume: cmd.volume } } }
    })
    return
  }
  if (cmd.type === 'jingleMute') {
    await commitIfChanged(d, code, async (cur) => {
      const jingle = cur.state.jingles?.[cmd.teamId]
      if (!jingle || !!jingle.muted === cmd.muted) return null
      return { ...cur.state, jingles: { ...cur.state.jingles, [cmd.teamId]: { ...jingle, muted: cmd.muted } } }
    })
    return
  }
  if (cmd.type === 'wheelSound') {
    await commitIfChanged(d, code, async (cur) => {
      const { wheelLast, wheel, fx } = cur.state
      const at = Date.now()
      const play = (id: string) => ({ ...cur.state, fx: { ...fx, replay: { n: (fx?.replay?.n ?? 0) + 1, at, case: id } } })
      if (cmd.case === null) return play('')
      // Choisi par l'animateur : il ne dévoile rien, même pendant que la roue tourne.
      if (cmd.case !== undefined) return (cur.state.wheelConfig ?? DEFAULT_WHEEL).cases.some((c) => c.id === cmd.case) ? play(cmd.case) : null
      // Pendant que la roue tourne, ce serait dévoiler la case.
      if (!wheelLast || (wheel?.startedAt != null && at < wheel.startedAt + wheelSpinMs(cur.state.wheelConfig ?? DEFAULT_WHEEL))) return null
      return play(wheelLast)
    })
    return
  }
  if (cmd.type === 'horn') {
    await commitIfChanged(d, code, async (cur) => {
      const at = Date.now()
      const last = cur.state.fx?.horn
      // Double appui : une seule corne.
      if (last && at - last.at < HORN_GAP_MS) return null
      return { ...cur.state, fx: { ...cur.state.fx, horn: { n: (last?.n ?? 0) + 1, at } } }
    })
    return
  }
  if (cmd.type === 'adjustScore') {
    await d.store.addScoreEvent({ gameId: g.id, teamId: cmd.teamId, points: cmd.points, reason: cmd.reason, roundKey: null })
    await touch(d, code)
    return
  }
  // Passage automatique déjà fait (ou l'animateur a bougé entre-temps) : rien à faire.
  if (cmd.type === 'nextFrom' && (g.state.phase !== 'playing' || g.state.index !== cmd.index || g.state.step !== cmd.step)) return
  const rows = await quizRows(d, g.quizId)
  if ((cmd.type === 'next' || cmd.type === 'nextFrom') && programmeDone(g.state, rows)) {
    if (wheelComesNext(g.state, rows)) {
      const fresh = await withWheel(d)
      await commitIfChanged(d, code, async (cur) => (wheelComesNext(cur.state, rows) ? wheelReduce(fresh(cur.state), { type: 'wheelShow' }, Date.now()) : null))
      return
    }
    // Double appui sur « Suivant » : la roue vient d'arriver, on ne la range pas aussitôt.
    if (cmd.type === 'nextFrom' && g.state.wheel?.show && Date.now() - (g.state.wheelPresentedAt ?? 0) < WHEEL_SETTLE_MS) return
  }
  // Changer d'écran range la roue : sa case est comptée avant.
  if (g.state.wheel) await applyWheel(d, code, g, g.state.wheel.spin)
  const metas = buildMetas(rows)
  if (cmd.type === 'end') {
    const ids = rows.slice(0, g.state.index + 1).flatMap((r) => (r.question ? [r.question.id] : []))
    await d.store.recordPlayed(g.id, ids)
  }
  const fresh = cmd.type === 'start' ? await withWheel(d) : (st: GameState) => st
  const { before, after } = await commit(d, code, async (cur) => {
    const wins = await d.store.listWins(cur.id)
    const next = reduceHost(
      fresh(cur.state),
      cmd,
      metas,
      new Set([...wins.map((w) => w.roundKey), ...(cur.state.scored ?? [])]),
      Date.now(),
    )
    // Changer d'écran range la roue.
    const moved = next.index !== cur.state.index || next.step !== cur.state.step || next.phase !== cur.state.phase
    return moved && next.wheel ? { ...next, wheel: undefined } : next
  })
  const done = new Set(before.scored ?? [])
  const scored = (after.scored ?? []).filter((k) => !done.has(k))
  if (scored.length === 0) return
  const teams = await d.store.listTeams(g.id)
  // Points écrits après le commit : si une écriture échoue en cours de boucle, l'animateur corrige à la main.
  let crowd: { teamId: string; delay: number } | null = null
  const perfectDone = new Set<string>()
  for (const key of scored) {
    const [itemId, idx] = key.split('#')
    const q = rows.find((r) => r.id === itemId)?.question
    // Tour par tour révélé sans prix exact : le bonus de la plus proche (le passage dans `scored` n'arrive qu'une fois).
    const near = q ? getFormat(q.format).turns?.bonus?.(q.content, after.guesses?.[key] ?? []) : null
    if (near && teams.some((t) => t.id === near.teamId)) {
      await d.store.addScoreEvent({ gameId: g.id, teamId: near.teamId, points: heldPoints(after, key, near.teamId, near.points), reason: 'bonus', roundKey: key })
    }
    const tf = q ? getFormat(q.format).team : undefined
    if (!q || !tf) continue
    const answers = await latestTeamAnswers(d.store, g.id, key, teams.map((t) => t.id))
    const voted = teams.filter((t) => answers.has(t.id))
    if (tf.allWrongFxMs !== undefined && voted.length > 0 && voted.every((t) => tf.score(q.content, Number(idx), answers.get(t.id)!) === 0)) {
      crowd = { teamId: voted[0].id, delay: tf.allWrongFxMs }
    }
    for (const t of teams) {
      const text = answers.get(t.id)
      const points = text === undefined ? 0 : tf.score(q.content, Number(idx), text) * q.points
      if (points > 0) await d.store.addScoreEvent({ gameId: g.id, teamId: t.id, points: heldPoints(after, key, t.id, points), reason: 'round', roundKey: key })
    }
    // Sans faute : quand cette révélation complète la question (toutes ses manches comptées), une seule fois.
    const keys = tf.rounds(q.content).map((_, i) => `${itemId}#${i}`)
    if (tf.perfect && !keys.every((k) => done.has(k)) && keys.every((k) => (after.scored ?? []).includes(k)) && !perfectDone.has(itemId)) {
      perfectDone.add(itemId)
      const per = await Promise.all(keys.map((k) => (k === key ? answers : latestTeamAnswers(d.store, g.id, k, teams.map((t) => t.id)))))
      for (const t of teams) {
        if (!tf.perfect(q.content, per.map((m) => m.get(t.id)))) continue
        await d.store.addScoreEvent({ gameId: g.id, teamId: t.id, points: heldPoints(after, itemId, t.id, PERFECT_BONUS), reason: 'bonus', roundKey: itemId })
      }
    }
  }
  await touch(d, code)
  if (!d.wrongFx || !crowd) return
  // Tout le monde s'est trompé : les singes, seulement si la réponse est toujours à l'écran. Décoratif : un échec ne gêne jamais la suite.
  const { teamId, delay } = crowd
  try {
    await commitIfChanged(d, code, async ({ state: st }) =>
      st.phase === 'playing' && st.index === after.index && st.step === after.step
        ? withWrong(st, { at: Date.now() + delay, teamId, text: '', everywhere: true })
        : null)
  } catch (e) {
    console.warn('Singes choqués non affichés', e)
  }
}
