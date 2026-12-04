import type { z } from 'zod'
import type { PublicSnapshot, TeamView } from '@/engine/snapshot'

export type FormatId = 'swap-face' | 'drapeaux'
export interface PublicItemView { format: FormatId; step: number; data: Record<string, unknown> }
export interface HostItemView { answer: string; notes?: string }
export interface SpeedConfig<C> {
  openStep: number
  revealStep: number
  acceptedAnswers(content: C): string[]
  /** Vrai si la saisie doit être refusée même si la tolérance aux fautes l'accepterait (ex. un pays voisin). */
  rejects?(content: C, input: string): boolean
}
export interface FormatDef<C> {
  id: FormatId
  label: string
  schema: z.ZodType<C>
  /** nombre d'étapes de révélation */
  steps: number
  speed?: SpeedConfig<C>
  publicView(content: C, step: number): Record<string, unknown>
  hostView(content: C): HostItemView
  /** libellé court de la question pour les listes */
  summary(content: C): string
}

export interface ScreenViewProps {
  view: PublicItemView
  round: NonNullable<PublicSnapshot['current']>['round']
  teams: TeamView[]
}
export interface EditorProps<C = unknown> {
  themeId: string
  questionId?: string
  initial?: C
  initialPoints?: number
}
