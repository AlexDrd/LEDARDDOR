import { heldLives, heldViews } from './held'
import { computeScores } from '@/engine/scores'
import { duelStatus, turnLog, type DuelJudgement, type DuelStatus, type DuelLives } from '@/engine/duel'
import { turnTeamId } from '@/engine/turns'
import type { GameState, ItemMeta } from '@/engine/types'
import { answerShown, revealAt, wheelReady } from '@/engine/moments'
import { ambianceOn } from '@/lib/ambiance'
import { reduceHost } from '@/engine/reducer'
import type { FinderView, PublicSnapshot } from '@/engine/snapshot'
import { getFormat, resolveSteps } from '@/formats/registry'
import type { DuelConfig } from '@/formats/types'
import type { AttemptRow, GameRow, GameStore, QuizItemRow } from './store'
import { boardPage } from './quiz-rows'

/** Réponse d'une équipe = sa tentative la plus récente, quel que soit le nombre de tentatives de la manche. */
export async function latestTeamAnswers(store: GameStore, gameId: string, key: string, teamIds: string[]): Promise<Map<string, string>> {
  return new Map([...(await latestTeamAttempts(store, gameId, key, teamIds))].map(([id, a]) => [id, a.text]))
}

async function latestTeamAttempts(store: GameStore, gameId: string, key: string, teamIds: string[]): Promise<Map<string, AttemptRow>> {
  return new Map((await store.latestAttemptPerTeam(gameId, key, teamIds)).map((a) => [a.teamId, a]))
}

export function buildMetas(rows: QuizItemRow[]): ItemMeta[] {
  return rows.map((r) => {
    // « Au programme » : le titre seul, puis un jeu de plus à chaque étape. Jeu surprise : la catégorie, puis le jeu.
    if (r.kind !== 'question' || !r.question) return { id: r.id, kind: r.kind, steps: r.intro?.surprise ? 2 : 1 + (r.programme?.length ?? 0) }
    const f = getFormat(r.question.format)
    const meta: ItemMeta = { id: r.id, kind: 'question', steps: resolveSteps(f, r.question.content) }
    if (f.speed) meta.speed = { openStep: f.speed.openStep, revealStep: f.speed.revealStep }
    if (f.team) meta.team = { rounds: f.team.rounds(r.question.content), seconds: f.team.seconds(r.question.content) }
    if (f.turns) meta.turns = { openStep: f.turns.openStep, revealStep: f.turns.revealStep, seconds: f.turns.seconds(r.question.content) }
    if (f.duel) meta.duel = { playStep: f.duel.playStep(r.question.content), resultStep: f.duel.resultStep(r.question.content) }
    return meta
  })
}

/**
 * Secondes du chrono que « Suivant » démarrerait (manche équipe ou tours), null sinon.
 * Rejoue le réducteur : un chrono déjà en cours ou une manche déjà jouée ne compte pas.
 */
export function nextTimerOf(state: GameState, metas: ItemMeta[], closedKeys: ReadonlySet<string>, now: number): number | null {
  if (state.phase !== 'playing') return null
  const r = reduceHost(state, { type: 'next' }, metas, closedKeys, now).round
  const deadline = r?.status === 'open' ? (r.team?.deadline ?? r.turn?.deadline ?? null) : null
  if (!r || deadline === null) return null
  const running = state.round?.key === r.key && (state.round.team?.deadline ?? state.round.turn?.deadline) === deadline
  return running ? null : Math.round((deadline - now) / 1000)
}

export interface DuelContext {
  cfg: DuelConfig<unknown>
  content: unknown
  key: string
  history: DuelJudgement[]
  lives: DuelLives
  status: DuelStatus
}

/** Contexte du duel d'un élément (`null` si ce n'est pas un duel) ; l'état dérive de l'historique seul. */
export function duelContext(row: QuizItemRow | undefined, st: GameState, teamIds: string[], history?: DuelJudgement[]): DuelContext | null {
  const q = row?.question
  const cfg = q ? getFormat(q.format).duel : undefined
  if (!row || !q || !cfg) return null
  const h = history ?? st.duels?.[row.id] ?? []
  const lives = heldLives(st, row.id, teamIds, cfg.lives(q.content))
  const status = duelStatus(teamIds, st.index, lives, cfg.kind(q.content), cfg.itemCount(q.content), h)
  return { cfg, content: q.content, key: row.id, history: h, lives, status }
}

export function nextLabelOf(rows: QuizItemRow[], index: number): string | null {
  const n = rows[index + 1]
  if (!n) return null
  if (n.label) return n.label
  if (n.kind === 'question' && n.question) return getFormat(n.question.format).label
  return n.kind === 'scores' ? 'Scores' : 'Titre'
}

export async function buildPublic(store: GameStore, game: GameRow, rows: QuizItemRow[]): Promise<PublicSnapshot> {
  const [teams, players, events, wins] = await Promise.all([
    store.listTeams(game.id), store.listPlayers(game.id),
    store.listScoreEvents(game.id), store.listWins(game.id),
  ])
  const scores = computeScores(teams.map((t) => t.id), events)
  const s = game.state
  const finder = (playerId: string | null | undefined): { player?: FinderView } => {
    const p = playerId ? players.find((x) => x.id === playerId) : undefined
    const avatar = p && s.avatars?.[p.id]
    return p ? { player: { nickname: p.nickname, ...(avatar ? { avatar } : {}) } } : {}
  }
  const row = s.phase === 'playing' ? rows[s.index] : undefined
  let current: PublicSnapshot['current'] = null
  if (row) {
    const meta = buildMetas([row])[0]
    let view = null
    if (row.kind === 'question' && row.question) {
      const data = getFormat(row.question.format).publicView(row.question.content, s.step)
      // Jeux en tableau (drapeaux, têtes) : le tableau en cours (cases déjà jouées, case de la question courante).
      const page = boardPage(rows, s.index)
      // Bonus de la roue : vies de départ propres à chaque équipe.
      const lives = duelContext(row, s, teams.map((t) => t.id))?.lives
      view = { format: row.question.format, step: s.step, data: { ...data, ...(page ? { page } : {}), ...(typeof lives === 'object' ? { teamLives: lives } : {}) } }
    }
    let round: NonNullable<PublicSnapshot['current']>['round'] = null
    if (s.round) {
      const w = wins.find((x) => x.roundKey === s.round!.key)
      round = { status: s.round.status, winner: w ? { teamId: w.teamId, ...finder(w.playerId) } : null }
      const tn = s.round.turn
      if (tn && row.question) {
        const f = getFormat(row.question.format)
        const content = row.question.content
        round.turn = {
          teamId: s.round.status === 'open' && teams.length > 0 ? turnTeamId(teams.map((t) => t.id), s.index, tn.n) : null,
          deadline: tn.deadline,
          history: (s.guesses?.[s.round.key] ?? []).map((g) => ({
            teamId: g.teamId, value: g.value, verdict: f.turns!.judge(content, g.value),
          })),
        }
      }
      const dc = duelContext(row, s, teams.map((t) => t.id))
      if (dc && s.round.key === dc.key) {
        const { cfg, content, history, status } = dc
        const ids = teams.map((t) => t.id)
        const lastJ = history[history.length - 1]
        let last: NonNullable<NonNullable<typeof round.duel>['last']> | null = null
        const race = cfg.kind(content) === 'race'
        if (lastJ && race) {
          const idx = history.length - 1
          if (idx < cfg.itemCount(content)) last = { teamId: lastJ.teamId ?? '', ok: lastJ.ok, text: cfg.reveal(content, idx).text, ...finder(lastJ.playerId) }
        } else if (lastJ) {
          const judged = duelStatus(ids, s.index, dc.lives, cfg.kind(content), cfg.itemCount(content), history.slice(0, -1)).turnTeamId
          const idx = cfg.kind(content) === 'list' ? history.length - 1 : lastJ.face
          const inRange = idx !== undefined && idx >= 0 && idx < cfg.itemCount(content)
          if (judged && idx !== undefined && inRange) {
            const r = cfg.reveal(content, idx)
            last = { teamId: judged, ok: lastJ.ok, text: r.text, ...(r.image ? { image: r.image } : {}) }
          } else if (judged) {
            last = { teamId: judged, ok: false, text: 'Raté' }
          }
        }
        const faces = cfg.kind(content) === 'faces'
        // Visages : l'équipe qui a trouvé chaque visage (petit point de sa couleur sur la case).
        const finders = new Map<number, string>()
        if (faces) {
          const turns = turnLog(ids, s.index, dc.lives, 'faces', cfg.itemCount(content), history)
          history.forEach((j, k) => { const t = turns[k]?.teamId; if (j.ok && j.face !== undefined && t) finders.set(j.face, t) })
        }
        const over = s.round.status === 'closed' || status.winnerTeamId !== null
        const inGrid = (index: number) => index >= 0 && index < cfg.itemCount(content)
        round.duel = {
          teams: ids.map((teamId) => ({ teamId, lives: status.lives[teamId], alive: status.alive.includes(teamId), ...(race ? { found: status.found[teamId] ?? 0 } : {}) })),
          turnTeamId: s.round.status === 'open' ? status.turnTeamId : null,
          last,
          cited: status.cited.filter(inGrid).map((index) => {
            const r = cfg.reveal(content, index)
            const teamId = finders.get(index)
            return { index, name: r.text, image: r.image ?? '', ...(teamId ? { teamId } : {}) }
          }),
          // Duel fini : les visages que personne n'a trouvés, pour révéler toute la grille.
          ...(faces && over
            ? {
                missed: Array.from({ length: cfg.itemCount(content) }, (_, index) => index)
                  .filter((index) => !status.cited.includes(index))
                  .map((index) => { const r = cfg.reveal(content, index); return { index, name: r.text, image: r.image ?? '' } }),
              }
            : {}),
          ...(race
            ? {
                current: s.round.status === 'open' && status.nextItem !== null && cfg.ask ? cfg.ask(content, status.nextItem) : null,
                phones: !!s.calcPhones && s.round.status === 'open' && status.nextItem !== null,
                log: history.slice(0, cfg.itemCount(content)).map((j, i) => ({ text: cfg.reveal(content, i).text, teamId: j.ok ? (j.teamId ?? null) : null })),
              }
            : cfg.kind(content) === 'list'
              ? {
                  log: turnLog(ids, s.index, dc.lives, 'list', cfg.itemCount(content), history.slice(0, cfg.itemCount(content)))
                    .map((e, i) => ({ text: cfg.reveal(content, i).text, teamId: e.teamId, ok: e.ok })),
                }
              : {}),
          timer: s.round.status === 'open' && s.duelTimer?.key === dc.key && s.duelTimer.expected === history.length ? s.duelTimer.deadline : null,
          winnerTeamId: status.winnerTeamId,
          exhausted: status.exhausted,
          n: history.length,
        }
      }
      const rt = s.round.team
      if (rt) {
        const answers = await latestTeamAttempts(store, game.id, s.round.key, teams.map((t) => t.id))
        const q = row.question
        const f = q ? getFormat(q.format) : undefined
        round.team = {
          deadline: rt.deadline,
          answered: teams.filter((t) => answers.has(t.id)).map((t) => t.id),
          auto: !!f?.team?.autoReveal,
          revealAt: f?.team?.autoReveal ? revealAt(s) : null,
          results: rt.revealed && q && f?.team
            ? teams.map((t) => {
                const given = answers.get(t.id)
                const answer = given?.text ?? null
                return { teamId: t.id, answer, correct: answer !== null && f.team!.score(q.content, rt.index, answer) > 0, ...finder(given?.playerId) }
              })
            : null,
        }
        // Sans faute : à la révélation de la dernière manche de la question, toutes ses réponses parfaites.
        const tf = f?.team
        const last = q && tf ? tf.rounds(q.content).length - 1 : -1
        if (rt.revealed && q && tf?.perfect && rt.index === last) {
          const ids = teams.map((t) => t.id)
          const per = await Promise.all(Array.from({ length: last + 1 }, (_, i) => (i === rt.index ? Promise.resolve(answers) : latestTeamAttempts(store, game.id, `${row.id}#${i}`, ids))))
          const perfect = ids.filter((id) => tf.perfect!(q.content, per.map((m) => m.get(id)?.text)))
          if (perfect.length > 0) round.team.perfect = perfect
        }
      }
    }
    current = { itemId: row.id, kind: row.kind, label: row.label, ...(row.intro ? { intro: row.intro } : {}), ...(row.programme ? { programme: { total: row.programme.length, shown: row.programme.slice(0, s.step) } } : {}), step: s.step, stepStartedAt: s.stepStartedAt ?? null, steps: meta.steps, view, round }
  }
  return {
    code: game.code, version: game.version, serverNow: Date.now(), phase: s.phase, closed: !!s.closed, overlay: s.overlay, nextCode: s.nextCode ?? null,
    wheel: s.wheel ?? null, wheelSpins: s.wheelSpins ?? {}, wheelLocked: !!s.wheelLocked, wheelReady: wheelReady(s, rows), held: heldViews(s, rows), ...(s.wheelLast ? { wheelLast: s.wheelLast } : {}), ...(s.wheelConfig ? { wheelConfig: s.wheelConfig } : {}), fx: s.fx ?? {},
    jingles: s.jingles ?? {}, ambiance: s.ambiance ?? {}, calcPhones: !!s.calcPhones,
    reactionsOpen: ambianceOn(s.ambiance, 'reactions') && answerShown(s, row ? buildMetas([row])[0] : undefined),
    teams: teams.map((t) => {
      const ps = players.filter((p) => p.teamId === t.id)
      return { id: t.id, name: t.name, color: t.color, score: scores[t.id] ?? 0, players: ps.length, nicknames: ps.map((p) => p.nickname), avatars: ps.map((p) => s.avatars?.[p.id] ?? null) }
    }),
    unassigned: players.filter((p) => p.teamId === null).map((p) => p.nickname),
    unassignedAvatars: players.filter((p) => p.teamId === null).map((p) => s.avatars?.[p.id] ?? null),
    current,
    upcoming: upcomingMedia(rows, Math.max(0, s.index)),
  }
}

const MEDIA_KEY = /^[\w-]+(\/[\w-]+)*\.(jpe?g|png|webp|gif|avif)$/i
/** Clés des images des questions de l'écran `from` et des deux suivants (au plus 40) : rien que des noms de fichier opaques, aucune réponse. */
export function upcomingMedia(rows: QuizItemRow[], from: number): string[] {
  const found = new Set<string>()
  const walk = (v: unknown) => {
    if (found.size >= 40) return
    if (typeof v === 'string') { if (MEDIA_KEY.test(v)) found.add(v) }
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  for (const r of rows.slice(from, from + 3)) walk(r.question?.content)
  return [...found]
}
