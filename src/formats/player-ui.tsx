'use client'

import type { ComponentType } from 'react'
import type { FormatId, PlayerAnswerProps } from './types'
import { PlayerAnswer as ComparaisonAnswer } from './comparaison/PlayerAnswer'
import { PlayerAnswer as ClassementAnswer } from './classement/PlayerAnswer'
import { PlayerAnswer as JustePrixAnswer } from './juste-prix/PlayerAnswer'

/** Saisie de réponse téléphone par format (client uniquement). Sans entrée : champ texte par défaut. */
export const PLAYER_ANSWER: Partial<Record<FormatId, ComponentType<PlayerAnswerProps>>> = {
  comparaison: ComparaisonAnswer,
  classement: ClassementAnswer,
  'juste-prix': JustePrixAnswer,
}
