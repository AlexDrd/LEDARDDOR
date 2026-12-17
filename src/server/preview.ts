import { z } from 'zod'
import type { HostSnapshot, PublicSnapshot } from '@/engine/snapshot'
import { FORMAT_IDS, getFormat, validateQuestionContent } from '@/formats/registry'
import type { FormatId, HostItemView } from '@/formats/types'
import { seeded } from '@/lib/generate/random'
import { defaultTeamColors } from '@/lib/team-colors'
import {
  addTestPlayer, createGame, getHostSnapshot, getPublicSnapshot, hostAction, simulateTeamAnswers, simulateTurnGuess, submitAnswer,
  ValidationError, type Deps,
} from './game-service'
import { MemoryGameStore } from './memory-store'

/**
 * Aperçu télé d'une question, sans quiz ni partie en base : à chaque appel, une partie est rejouée en mémoire
 * (le vrai moteur, avec l'écran d'annonce du jeu) à partir de la liste des actions de l'animateur.
 * Rien n'est écrit ni diffusé. Les équipes sont désignées par leur rang (0, 1…), leurs identifiants changeant à chaque rejeu.
 */
export const PreviewAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('next') }),
  z.object({ type: z.literal('prev') }),
  z.object({ type: z.literal('scores') }),
  /** Rapidité : l'équipe `team` donne la bonne réponse. */
  z.object({ type: z.literal('win'), team: z.number().int().min(0).max(3) }),
  /** Manche d'équipe : les équipes qui n'ont pas voté répondent au hasard. */
  z.object({ type: z.literal('teamAnswers') }),
  /** Tour par tour (Juste prix) : l'équipe qui a la main propose un prix. */
  z.object({ type: z.literal('guess') }),
  /** Duel : jugement de l'animateur (visage trouvé `face`, équipe `team` pour une course). */
  z.object({ type: z.literal('duel'), ok: z.boolean(), face: z.number().int().min(0).optional(), team: z.number().int().min(0).max(3).optional() }),
  z.object({ type: z.literal('duelUndo') }),
  /** Duel épuisé sans gagnant : calcul décisif (calcul mental) ou 5 mots de plus (orthographe). */
  z.object({ type: z.literal('duelAdd') }),
])
export type PreviewAction = z.infer<typeof PreviewAction>

export const PreviewRequest = z.object({
  format: z.enum(FORMAT_IDS as [FormatId, ...FormatId[]]),
  content: z.unknown(),
  points: z.number().int().min(0).max(100).optional(),
  teams: z.number().int().min(2).max(4).optional(),
  actions: z.array(PreviewAction).max(500),
})
export type PreviewRequest = z.infer<typeof PreviewRequest>

export interface PreviewResult {
  snapshot: PublicSnapshot
  /** Ce que voit l'animateur : réponse et notes de l'étape. */
  host: HostItemView | null
  position: number
  total: number
  duel: HostSnapshot['duel']
  /** Simulations possibles à cet instant. */
  can: { win: boolean; teamAnswers: boolean; guess: boolean; duel: boolean }
  /** Actions sans effet possible (ignorées). */
  ignored: number
}

const TEAM_NAMES = ['Équipe A', 'Équipe B', 'Équipe C', 'Équipe D']
const QUIZ_ID = 'apercu'

export async function previewGame(input: PreviewRequest): Promise<PreviewResult> {
  const format = getFormat(input.format)
  const valid = validateQuestionContent(input.format, input.content)
  if (!valid.ok) throw new ValidationError(valid.errors.join(' · '))
  const content = format.schema.parse(input.content)
  const store = new MemoryGameStore()
  store.seedQuiz(QUIZ_ID, [{
    id: 'apercu-item', position: 0, kind: 'question', label: null,
    question: { id: 'apercu-question', format: input.format, content, points: input.points ?? 1 },
  }])
  const d: Deps = { store, broadcaster: { send: async () => {} }, introScreens: true }
  const n = input.teams ?? 2
  const colors = defaultTeamColors(n)
  const { code } = await createGame(d, { quizId: QUIZ_ID, teams: TEAM_NAMES.slice(0, n).map((name, i) => ({ name, color: colors[i] })) })
  const game = (await store.getGameByCode(code))!
  const teams = await store.listTeams(game.id)
  // Un joueur par équipe, placé avant le lancement (comme au salon).
  const tokens: string[] = []
  for (const t of teams) {
    const p = await addTestPlayer(d, code, `Joueur ${t.name.slice(-1)}`)
    await hostAction(d, code, { type: 'assignPlayer', playerId: p.playerId, teamId: t.id })
    tokens.push(p.token)
  }
  await hostAction(d, code, { type: 'start' })

  let ignored = 0
  for (const [i, a] of input.actions.entries()) {
    const before = (await store.getGameByCode(code))!.version
    try {
      await apply(d, code, a, { teamIds: teams.map((t) => t.id), tokens, rand: seeded(i + 1) })
    } catch (e) {
      if (!(e instanceof ValidationError)) throw e
    }
    if ((await store.getGameByCode(code))!.version === before) ignored++
  }

  const { host, position, total, duel } = await getHostSnapshot(d, code)
  // Seul l'instantané public part à l'écran (rien de ce que voit l'animateur).
  const snapshot = await getPublicSnapshot(d, code)
  const round = snapshot.current?.round
  const open = round?.status === 'open'
  return {
    snapshot,
    host,
    position,
    total,
    duel,
    can: {
      win: open && !round.team && !round.turn && !round.duel && !!format.speed,
      teamAnswers: open && !!round.team && !!format.team?.sample,
      guess: open && !!round.turn && !!format.turns?.sample,
      duel: open && !!round.duel,
    },
    ignored,
  }
}

async function apply(
  d: Deps, code: string, a: PreviewAction, ctx: { teamIds: string[]; tokens: string[]; rand: () => number },
): Promise<void> {
  switch (a.type) {
    case 'next':
    case 'prev':
      return hostAction(d, code, { type: a.type })
    case 'scores':
      return hostAction(d, code, { type: 'toggleScores' })
    case 'win': {
      const token = ctx.tokens[a.team]
      const g = (await d.store.getGameByCode(code))!
      const row = (await d.store.getQuizItems(g.quizId))[0]
      const speed = row?.question ? getFormat(row.question.format).speed : undefined
      const answer = speed && row.question ? speed.acceptedAnswers(row.question.content)[0] : undefined
      if (!token || !answer) return
      await submitAnswer(d, code, token, answer)
      return
    }
    case 'teamAnswers':
      await simulateTeamAnswers(d, code, ctx.rand)
      return
    case 'guess':
      await simulateTurnGuess(d, code, ctx.rand)
      return
    case 'duelAdd': {
      const duel = (await getHostSnapshot(d, code)).duel
      if (!duel || duel.words === undefined) return
      return hostAction(d, code, { type: 'duelAddWords', expected: duel.expected, words: duel.words })
    }
    case 'duel':
    case 'duelUndo': {
      const expected = (await getHostSnapshot(d, code)).duel?.expected
      if (expected === undefined) return
      if (a.type === 'duelUndo') return hostAction(d, code, { type: 'duelUndo', expected })
      const teamId = a.team === undefined ? undefined : ctx.teamIds[a.team]
      return hostAction(d, code, { type: 'duelJudge', ok: a.ok, expected, ...(a.face !== undefined ? { face: a.face } : {}), ...(teamId ? { teamId } : {}) })
    }
  }
}
