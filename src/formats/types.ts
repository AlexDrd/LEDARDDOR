import type { z } from 'zod'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'

export type FormatId = 'swap-face' | 'drapeaux' | 'comparaison' | 'classement' | 'juste-prix' | 'duel'
export interface PublicItemView { format: FormatId; step: number; data: Record<string, unknown> }
export interface HostItemView { answer: string; notes?: string }
export interface SpeedConfig<C> {
  openStep: number
  revealStep: number
  acceptedAnswers(content: C): string[]
  /** Vrai si la saisie doit être refusée même si la tolérance aux fautes l'accepterait (ex. un pays voisin). */
  rejects?(content: C, input: string): boolean
}
export interface TeamConfig<C> {
  rounds(c: C): { openStep: number; revealStep: number }[]
  seconds(c: C): number
  isValid(c: C, index: number, text: string): boolean
  score(c: C, index: number, text: string): number
}
export type TurnVerdict = 'plus' | 'moins' | 'exact'
export interface TurnConfig<C> {
  openStep: number
  revealStep: number
  seconds(c: C): number
  /** Proposition saisie ; `null` si illisible. */
  parse(text: string): number | null
  judge(c: C, value: number): TurnVerdict
}
export interface DuelConfig<C> {
  playStep(c: C): number
  resultStep(c: C): number
  lives(c: C): number
  kind(c: C): 'list' | 'faces'
  itemCount(c: C): number
  /** Public, après jugement. */
  reveal(c: C, index: number): { text: string; image?: string }
  /** Animateur seulement. */
  prompt(c: C, index: number): string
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
export interface EditorProps<C = unknown> {
  themeId: string
  questionId?: string
  initial?: C
  initialPoints?: number
}
