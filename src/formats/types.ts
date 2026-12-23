import type { GenerateRequest } from '@/server/generate'
import type { z } from 'zod'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'

export type FormatId = 'swap-face' | 'drapeaux' | 'comparaison' | 'classement' | 'juste-prix' | 'duel' | 'raciste' | 'crossfit'
export interface PublicItemView { format: FormatId; step: number; data: Record<string, unknown> }
export interface HostItemView { answer: string; notes?: string }
export interface SpeedConfig<C> {
  openStep: number
  revealStep: number
  acceptedAnswers(content: C): string[]
  /** Ordre des mots libre (prénom et nom inversés). Aucune faute de frappe n'est jamais tolérée. */
  anyOrder?: boolean
  /** Chaque mauvaise réponse montre le singe choqué (sinon : une fois sur deux) ; toujours un seul singe. */
  wrongEverywhere?: boolean
  /** Pause minimale entre deux singes (absente : WRONG_GAP_MS ; 0 : aucune). */
  wrongGapMs?: number
}
export interface TeamConfig<C> {
  rounds(c: C): { openStep: number; revealStep: number }[]
  seconds(c: C): number
  isValid(c: C, index: number, text: string): boolean
  /** Temps écoulé : la réponse s'affiche toute seule (sinon l'animateur la lance). */
  autoReveal?: boolean
  score(c: C, index: number, text: string): number
  /** Réponse plausible (valide) pour le simulateur de l'animateur. `rand` : aléatoire dans [0, 1[. */
  sample?(c: C, index: number, rand: () => number): string
  /** Aucune bonne réponse : le singe choqué, ce temps (ms) après la révélation, une fois la réponse vue. Absent : jamais. */
  allWrongFxMs?: number
  /**
   * Sans faute : vrai si les réponses de l'équipe (une par manche de la question, `undefined` sans réponse) sont toutes parfaites.
   * Absent : pas de bonus sans faute dans ce jeu. Le bonus (PERFECT_BONUS) tombe à la révélation de la dernière manche.
   */
  perfect?(c: C, answers: readonly (string | undefined)[]): boolean
}
/** Points en plus pour une question sans faute (classement entier, toutes les paires d'une comparaison). */
export const PERFECT_BONUS = 1
export type TurnVerdict = 'plus' | 'moins' | 'exact'
export interface TurnConfig<C> {
  openStep: number
  revealStep: number
  seconds(c: C): number
  /** Proposition saisie ; `null` si illisible. */
  parse(text: string): number | null
  judge(c: C, value: number): TurnVerdict
  /** Proposition complètement à côté : le texte à montrer avec le singe choqué ; sinon `null`. */
  wild?(c: C, value: number): string | null
  /** Test : une proposition plausible, qui tient compte des « plus » / « moins » déjà donnés. */
  sample?(c: C, history: { value: number; verdict: TurnVerdict }[], rand: () => number): string
  /** Fin de manche sans réponse exacte : points en plus pour une équipe (ex. la plus proche), sinon `null`. */
  bonus?(c: C, guesses: readonly { teamId: string; value: number }[]): { teamId: string; points: number } | null
}
export interface DuelConfig<C> {
  playStep(c: C): number
  resultStep(c: C): number
  lives(c: C): number
  kind(c: C): 'list' | 'faces' | 'race'
  itemCount(c: C): number
  /** Public, après jugement. */
  reveal(c: C, index: number): { text: string; image?: string }
  /** Animateur seulement. */
  prompt(c: C, index: number): string
  /** Course : l'énoncé public de l'item en jeu, sans la réponse. */
  ask?(c: C, index: number): string
  /** Course : réponse tapée sur un téléphone, juste ou non. */
  accepts?(c: C, index: number, text: string): boolean
  /** Aide pour l'animateur seul (ex. définition du mot), si elle existe. */
  hint?(c: C, index: number): string | undefined
}
export interface FormatDef<C> {
  id: FormatId
  label: string
  schema: z.ZodType<C>
  /** nombre d'étapes de révélation */
  steps: number | ((c: C) => number)
  speed?: SpeedConfig<C>
  team?: TeamConfig<C>
  turns?: TurnConfig<C>
  duel?: DuelConfig<C>
  publicView(content: C, step: number): Record<string, unknown>
  /** `step` : étape courante (facultative), pour les formats qui n'en montrent qu'une partie à l'animateur. */
  hostView(content: C, step?: number): HostItemView
  /** libellé court de la question pour les listes */
  summary(content: C): string
}

export interface ScreenViewProps {
  view: PublicItemView
  round: NonNullable<PublicSnapshot['current']>['round']
  teams: TeamView[]
  /** Heure serveur d'arrivée à l'étape courante (compte à rebours de mémorisation du Duel). */
  stepStartedAt?: number | null
}
export interface PlayerAnswerProps {
  code: string
  view: PublicItemView
  round: NonNullable<PublicSnapshot['current']>['round']
  myTeamAnswer: string | null
  /** Équipe actuelle du joueur (suit les changements d'équipe). */
  myTeamId: string
  teams: TeamView[]
  /** Rejette avec un message français lisible si la réponse n'est pas enregistrée. */
  onAnswer: (text: string) => Promise<void>
}
/** Réponse de l'équipe laissée sur le téléphone pendant la révélation (lecture seule). */
export type PlayerReviewProps = Pick<PlayerAnswerProps, 'view' | 'myTeamAnswer'>
export interface EditorProps<C = unknown> {
  themeId: string
  questionId?: string
  initial?: C
  initialPoints?: number
  /** Contenu issu de « Générer » : la demande d'origine (affiche les boutons « Changer » de chaque élément). */
  origin?: GenerateRequest
  /** Page où revenir après l'enregistrement (l'éditeur du quiz d'où l'on vient) ; la page du thème sinon. */
  returnTo?: string
}
