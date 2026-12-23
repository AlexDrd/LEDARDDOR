import type { GameState, HeldBonus, ItemKind } from './types'
import type { FormatId, HostItemView, PublicItemView } from '@/formats/types'
import type { AttemptRow } from '@/server/store'

/** Joueur qui a donné une réponse : son pseudo et son emoji. */
export interface FinderView { nickname: string; avatar?: string }
export interface TeamView {
  id: string
  name: string
  color: string
  score: number
  players: number
  nicknames: string[]
  /** Emojis, dans l'ordre de `nicknames`. */
  avatars?: (string | null)[]
}
/** Jeu au programme ; `id` (jeu ou variante de duel) choisit sa mise en scène sur la télé. */
export interface ProgrammeGame { id: string; title: string }
/** Noms seulement : chaque jeu s'explique à sa première apparition. `total` : nombre de jeux à présenter (roue comprise) ; `shown` : ceux déjà annoncés, le dernier est celui du moment. */
export interface ProgrammeView { total: number; shown: ProgrammeGame[] }

/** Bonus de la roue gardé par une équipe. `now` : son jeu est en cours ; `game` : nom du jeu visé (null : plus aucun à venir). */
export type HeldView = Omit<HeldBonus, 'items'> & { now: boolean; game: string | null }

export interface PublicSnapshot {
  code: string
  version: number
  /** Date.now() du serveur à la construction : les clients en déduisent leur décalage d'horloge. */
  serverNow: number
  phase: GameState['phase']
  /** Partie fermée par l'animateur (pas de cérémonie). */
  closed?: boolean
  overlay: GameState['overlay']
  /** Roue des jokers à l'écran, sinon null ; tours déjà utilisés par équipe. */
  wheel: GameState['wheel'] | null
  wheelSpins: Record<string, number>
  /** Cases, textes et réglages de la roue ; absente : la roue d'origine. */
  wheelConfig?: GameState['wheelConfig']
  /** Bonus gardés par les équipes, en attente ou en cours. */
  held?: HeldView[]
  /** L'animateur a bloqué la roue sur les téléphones. */
  wheelLocked?: boolean
  /** La première question est passée à l'écran : avant, seul l'animateur montre la roue. */
  wheelReady?: boolean
  /** Dernière case sortie, pour rejouer son son. */
  wheelLast?: string
  /** Effets d'ambiance (corne de bateau, singe gêné) : joués par la télé quand ils sont récents. */
  fx?: GameState['fx']
  jingles?: GameState['jingles']
  ambiance?: GameState['ambiance']
  /** Calcul mental : réponses sur les téléphones (réglage de l'animateur, gardé toute la soirée). */
  calcPhones?: boolean
  /** La réponse est tombée et l'animateur laisse faire : les joueurs peuvent envoyer des réactions. */
  reactionsOpen?: boolean
  /** Images de l'écran en cours et des deux suivants (clés du stockage) : la télé les charge d'avance. */
  upcoming?: string[]
  /** Partie suivante (lancée depuis cette partie terminée), sinon null. */
  nextCode: string | null
  teams: TeamView[]
  /** Pseudos des joueurs pas encore placés dans une équipe (ordre d'arrivée). */
  unassigned: string[]
  /** Leurs emojis, dans le même ordre. */
  unassignedAvatars?: (string | null)[]
  current: null | {
    itemId: string
    kind: ItemKind
    label: string | null
    /** Écran d'annonce : le jeu qui suit (variante de duel comprise) ; `surprise` : dévoilé à la deuxième étape seulement. */
    intro?: { format: FormatId; variant?: string; surprise?: boolean; board?: { number: number; count: number; size: number } }
    /** Titre « Au programme » : les jeux déjà présentés. */
    programme?: ProgrammeView
    step: number
    stepStartedAt: number | null
    steps: number
    view: PublicItemView | null
    round: null | {
      status: 'open' | 'closed'
      /** `player` absent : point donné à l'équipe par l'animateur. */
      winner: null | { teamId: string; player?: FinderView }
      turn?: {
        teamId: string | null
        deadline: number | null
        history: { teamId: string; value: number; verdict: 'plus' | 'moins' | 'exact' }[]
      }
      duel?: {
        /** `found` : course (calcul mental), bonnes réponses de l'équipe ; `lives` = nombre à atteindre pour gagner. */
        teams: { teamId: string; lives: number; alive: boolean; found?: number }[]
        turnTeamId: string | null
        last: null | { teamId: string; ok: boolean; text: string; image?: string; player?: FinderView }
        /** `teamId` : l'équipe qui a trouvé ce visage. */
        cited: { index: number; name: string; image: string; teamId?: string }[]
        /** Visages, duel terminé seulement : ceux que personne n'a trouvés (jamais avant, la grille resterait secrète). */
        missed?: { index: number; name: string; image: string }[]
        /**
         * Course (calcul mental) : l'énoncé en jeu, sans la réponse, et l'historique des items joués (`teamId` = qui a trouvé).
         * Liste (orthographe) : historique des mots épelés (`teamId` = qui jouait, `ok` = bien écrit).
         */
        current?: string | null
        /** Course : les téléphones peuvent répondre au calcul en jeu. */
        phones?: boolean
        log?: { text: string; teamId: string | null; ok?: boolean }[]
        /** Chrono lancé par l'animateur (heure serveur de fin), null sinon. */
        timer?: number | null
        winnerTeamId: string | null
        exhausted: boolean
        /** Nombre de jugements (sert de clé d'animation côté télé). */
        n: number
      }
      team?: {
        deadline: number | null
        answered: string[]
        /** Temps écoulé, la réponse s'affiche toute seule : le jeu le fait (`auto`), et quand (heure serveur ; null : pas maintenant). */
        auto?: boolean
        revealAt?: number | null
        results: null | { teamId: string; answer: string | null; correct: boolean; player?: FinderView }[]
        /** Révélation de la dernière manche : équipes qui ont fait un sans faute (bonus PERFECT_BONUS). */
        perfect?: string[]
      }
    }
  }
}
export interface PlayerSnapshot extends PublicSnapshot {
  me: { playerId: string; nickname: string; teamId: string | null; avatar?: string }
  /** dernière réponse de l'équipe actuelle du joueur pour la manche équipe en cours */
  myTeamAnswer: string | null
  /** Roue, chacun son tour : pseudos des coéquipiers qui la lancent avant lui (vide : il peut). */
  wheelWaitsFor?: string[]
}
export interface HostAttempt extends AttemptRow { nickname: string }
export type { AttemptRow }
export interface HostSnapshot extends PublicSnapshot {
  hostChannel: string
  /** Nom du quiz joué (null : introuvable). Réservé à l'animateur. */
  quizTitle: string | null
  host: HostItemView | null
  /** position (1-based) de l'élément courant et nombre total d'éléments (0 hors jeu) */
  position: number
  total: number
  attempts: HostAttempt[]
  /** Manche en cours (null : aucune) : les propositions reçues en direct s'y rattachent. */
  roundKey: string | null
  nextLabel: string | null
  /** Secondes du chrono que « Suivant » lancerait (manche équipe ou tours), null sinon. */
  nextTimer: number | null
  /** Sommaire de la partie (un groupe par jeu) et élément le plus loin atteint (index, -1 avant le début). */
  outline: { title: string; start: number; end: number; items: { index: number; label: string }[] }[]
  furthest: number
  /** Tous les joueurs (ordre d'arrivée), pour les placer dans les équipes. */
  players: { id: string; nickname: string; teamId: string | null; avatar?: string }[]
  /** Programme entièrement présenté : « Suivant » montre la roue. */
  nextWheel?: true
  /** Manche duel (ouverte ou fermée) ; `expected` = longueur de l'historique vue par l'animateur. */
  duel: null | {
    kind: 'list' | 'faces' | 'race'
    prompt: string | null
    expected: number
    faces?: { index: number; name: string; cited: boolean }[]
    /** Visages : le dernier visage validé (seul annulable sans fausser l'ordre des tours), sinon null. */
    lastFace?: number | null
    /** Liste (orthographe) : mots déjà joués, avec l'équipe qui jouait, puis les prochains mots. */
    played?: { text: string; teamId: string | null; ok: boolean }[]
    upcoming?: string[]
    /** Liste (orthographe) : nombre total de mots (sert de garde au bouton « Ajouter 5 mots »). */
    words?: number
    /** Définition du mot en cours (orthographe), si l'atelier en a une. */
    hint?: string | null
  }
}

/** Garde la version la plus haute (les diffusions peuvent arriver dans le désordre). */
export function mergeSnapshot<T extends PublicSnapshot>(prev: T | null, next: T): T {
  return prev && prev.version > next.version ? prev : next
}
