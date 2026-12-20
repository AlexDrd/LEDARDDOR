'use client'

import type { ComponentType } from 'react'
import type { FormatId, PlayerAnswerProps, PlayerReviewProps } from './types'
import { PlayerAnswer as ComparaisonAnswer } from './comparaison/PlayerAnswer'
import { PlayerAnswer as ClassementAnswer } from './classement/PlayerAnswer'
import { TeamOrder } from './classement/TeamOrder'
import { PlayerAnswer as JustePrixAnswer } from './juste-prix/PlayerAnswer'

/** Saisie de réponse téléphone par format (client uniquement). Sans entrée : champ texte par défaut. */
export const PLAYER_ANSWER: Partial<Record<FormatId, ComponentType<PlayerAnswerProps>>> = {
  comparaison: ComparaisonAnswer,
  // Même vote à deux boutons (A ou B).
  crossfit: ComparaisonAnswer,
  classement: ClassementAnswer,
  'juste-prix': JustePrixAnswer,
}

/** Ce que le téléphone garde affiché pendant la révélation. Sans entrée : « Regardez l'écran ». */
export const PLAYER_REVIEW: Partial<Record<FormatId, ComponentType<PlayerReviewProps>>> = { classement: TeamOrder }
