import type { GameState, ItemKind } from './types'
import type { HostItemView, PublicItemView } from '@/formats/types'
import type { AttemptRow } from '@/server/store'

export interface TeamView { id: string; name: string; color: string; score: number; players: number; nicknames: string[] }
export interface PublicSnapshot {
  code: string
  version: number
  /** Date.now() du serveur à la construction : les clients en déduisent leur décalage d'horloge. */
  serverNow: number
  phase: GameState['phase']
  /** Partie fermée par l'animateur (pas de cérémonie). */
  closed?: boolean
  overlay: GameState['overlay']
  teams: TeamView[]
  /** Pseudos des joueurs pas encore placés dans une équipe (ordre d'arrivée). */
  unassigned: string[]
  current: null | {
    itemId: string
    kind: ItemKind
    label: string | null
    step: number
    stepStartedAt: number | null
    steps: number
    view: PublicItemView | null
    round: null | {
      status: 'open' | 'closed'
      winner: null | { teamId: string }
      turn?: {
        teamId: string | null
        deadline: number | null
        history: { teamId: string; value: number; verdict: 'plus' | 'moins' | 'exact' }[]
      }
      duel?: {
        teams: { teamId: string; lives: number; alive: boolean }[]
        turnTeamId: string | null
        last: null | { teamId: string; ok: boolean; text: string; image?: string }
        cited: { index: number; name: string; image: string }[]
        winnerTeamId: string | null
        exhausted: boolean
        /** Nombre de jugements (sert de clé d'animation côté télé). */
        n: number
      }
      team?: {
        deadline: number | null
        answered: string[]
        results: null | { teamId: string; answer: string | null; correct: boolean }[]
      }
    }
  }
}
export interface PlayerSnapshot extends PublicSnapshot {
  me: { playerId: string; nickname: string; teamId: string | null }
  /** dernière réponse de l'équipe actuelle du joueur pour la manche équipe en cours */
  myTeamAnswer: string | null
}
export interface HostAttempt extends AttemptRow { nickname: string }
export interface HostSnapshot extends PublicSnapshot {
  hostChannel: string
  host: HostItemView | null
  /** position (1-based) de l'élément courant et nombre total d'éléments (0 hors jeu) */
  position: number
  total: number
  attempts: HostAttempt[]
  nextLabel: string | null
  /** Tous les joueurs (ordre d'arrivée), pour les placer dans les équipes. */
  players: { id: string; nickname: string; teamId: string | null }[]
  /** Manche duel (ouverte ou fermée) ; `expected` = longueur de l'historique vue par l'animateur. */
  duel: null | {
    prompt: string | null
    expected: number
    faces?: { index: number; name: string; cited: boolean }[]
  }
}

/** Garde la version la plus haute (les diffusions peuvent arriver dans le désordre). */
export function mergeSnapshot<T extends PublicSnapshot>(prev: T | null, next: T): T {
  return prev && prev.version > next.version ? prev : next
}
