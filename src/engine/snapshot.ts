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
  overlay: GameState['overlay']
  teams: TeamView[]
  current: null | {
    itemId: string
    kind: ItemKind
    label: string | null
    step: number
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
      team?: {
        deadline: number | null
        answered: string[]
        results: null | { teamId: string; answer: string | null; correct: boolean }[]
      }
    }
  }
}
export interface PlayerSnapshot extends PublicSnapshot {
  me: { playerId: string; nickname: string; teamId: string }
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
}

/** Garde la version la plus haute (les diffusions peuvent arriver dans le désordre). */
export function mergeSnapshot<T extends PublicSnapshot>(prev: T | null, next: T): T {
  return prev && prev.version > next.version ? prev : next
}
