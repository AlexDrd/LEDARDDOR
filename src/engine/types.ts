import type { AmbianceSwitches } from '@/lib/ambiance'
import type { WheelConfig, WheelKeep } from '@/lib/wheel'
import type { TeamJingle } from '@/lib/jingle'

/** 'intro' : écran d'annonce d'un jeu, inséré automatiquement avant chaque série (jamais stocké). */
export type ItemKind = 'question' | 'scores' | 'title' | 'intro'
export interface ItemMeta {
  id: string
  kind: ItemKind
  steps: number
  speed?: { openStep: number; revealStep: number }
  team?: { rounds: { openStep: number; revealStep: number }[]; seconds: number }
  turns?: { openStep: number; revealStep: number; seconds: number }
  duel?: { playStep: number; resultStep: number }
}
export interface RoundState {
  key: string
  status: 'open' | 'closed'
  team?: { index: number; deadline: number | null; revealed: boolean }
  turn?: { n: number; deadline: number | null }
}
export interface GameFx {
  /** Rappel à l'ordre (corne de bateau) lancé par l'animateur. */
  horn?: { n: number; at: number }
  /** Son d'une case de la roue joué à la demande de l'animateur (`case` : identifiant de la case ; vide : couper le son). */
  replay?: { n: number; at: number; case: string }
  /** Mauvaise réponse montrée avec le singe gêné. */
  wrong?: {
    n: number
    /** Moment où il sort (parfois un peu après la révélation, donc dans le futur). */
    at: number
    teamId: string
    /** Vide : trop proche de la bonne réponse pour être montrée (seulement avec `everywhere`). */
    text: string
    /** Montrée à chaque fois (sinon de temps en temps) ; un seul singe dans tous les cas. */
    everywhere?: boolean
    /** Variante tirée au hasard, au lieu de passer chacune à son tour. */
    random?: boolean
  }
}
/** Bonus de la roue gardé par une équipe (`id` : numéro de la roue) : il agit sur les éléments `items`. */
export interface HeldBonus {
  id: number
  teamId: string
  keep: WheelKeep
  /** Case sortie : son identifiant (image), son nom et son emoji, tels qu'ils étaient. */
  case: string
  label: string
  emoji: string
  items: string[]
}
export interface GameState {
  phase: 'lobby' | 'playing' | 'ended'
  /** Fermée par l'animateur (partie abandonnée) : terminée, sans cérémonie ni questions marquées jouées. */
  closed?: boolean
  index: number
  step: number
  overlay: 'scores' | null
  round: RoundState | null
  scored?: string[]
  /** Propositions des manches tour par tour, indexées par clé de manche (= id de l'élément). */
  guesses?: Record<string, { teamId: string; value: number }[]>
  /** Historique des jugements des duels, par clé de manche (= id de l'élément). Tout le reste en est dérivé. */
  duels?: Record<string, { ok: boolean; face?: number; teamId?: string; playerId?: string }[]>
  /** Chrono de duel lancé par l'animateur : valable pour la manche `key` tant que l'historique a `expected` jugements. */
  duelTimer?: { key: string; expected: number; deadline: number }
  /**
   * Roue des jokers à l'écran pour l'équipe : `pool` = cases sur le disque (indices de wheelSegments(wheelConfig)),
   * `segment`/`startedAt` = case tirée et début de la rotation (null tant que l'animateur n'a pas lancé).
   * `respin` : roue rouverte par une Relance (le tirage ne compte pas comme un tour).
   * `by` : pseudo du joueur qui l'a lancée depuis son téléphone (absent : l'animateur) ; `calledBy` : qui l'a fait venir.
   * `show` : simple présentation par l'animateur avant la partie (pas d'équipe, on ne la lance pas).
   */
  wheel?: { spin: number; teamId: string; pool: number[]; segment: number | null; startedAt: number | null; applied?: boolean; respin?: boolean; by?: string; calledBy?: string; show?: boolean }
  /** Numéro de la dernière roue affichée : il ne se répète jamais dans une partie. */
  wheelCount?: number
  /** Cases déjà tirées dans la partie (`id` de WheelSegment) : elles ne sont plus sur la roue. */
  wheelDrawn?: string[]
  /** Dernière case sortie (identifiant de WheelCase) : son son peut être rejoué, même la roue rangée. */
  wheelLast?: string
  /** Roue réglée dans l'Atelier, relue au début de la partie et à chaque roue affichée (absente : la roue d'origine). */
  wheelConfig?: WheelConfig
  /** Bonus gardés, dans l'ordre où ils sont sortis (ceux dont le jeu est passé restent, sans effet). */
  held?: HeldBonus[]
  /** Joueurs qui ont lancé la roue depuis leur téléphone, dans l'ordre (chacun son tour). */
  wheelLaunched?: string[]
  /** Roue bloquée sur les téléphones des joueurs par l'animateur. */
  wheelLocked?: boolean
  /** Derniers effets d'ambiance envoyés à la télé (`n` : numéro, `at` : heure serveur) ; chacun ne se joue qu'une fois. */
  fx?: GameFx
  /** Moment où la roue a été présentée pendant la partie : la fin du programme ne la présente qu'une fois. */
  wheelPresentedAt?: number
  /** Emoji de chaque joueur (voir `src/lib/avatars.ts`), par identifiant de joueur. */
  avatars?: Record<string, string>
  /** Cri enregistré par chaque équipe. */
  jingles?: Record<string, TeamJingle>
  /** Ambiance coupée ou remise par l'animateur (absent : tout est en marche). */
  ambiance?: AmbianceSwitches
  /** Calcul mental : les joueurs répondent sur leur téléphone (absent : à l'oral, l'animateur juge). */
  calcPhones?: boolean
  /** Tours de roue utilisés par équipe (les relances ne comptent pas). */
  wheelSpins?: Record<string, number>
  /** Date.now() du dernier déplacement (compte à rebours de mémorisation). */
  stepStartedAt?: number
  /** Élément le plus loin atteint dans la partie (pour « Revenir à jour » après un retour en arrière). */
  furthest?: number
  /** Partie suivante lancée depuis cette partie terminée : la télé et les téléphones la rejoignent d'eux-mêmes. */
  nextCode?: string
}
export type HostAction =
  | { type: 'start' }
  | { type: 'next' }
  /** Suivant, seulement si la partie est encore à cet élément et cette étape (passage automatique, jamais deux fois). */
  | { type: 'nextFrom'; index: number; step: number }
  | { type: 'prev' }
  /**
   * Saut direct à l'élément `index` (étape 0). `fresh` : rejoue à neuf les éléments `index`..`end`
   * (efface jugements de duel, propositions et manches déjà comptées ; les points déjà donnés restent).
   */
  | { type: 'goTo'; index: number; end?: number; fresh?: boolean }
  | { type: 'toggleScores' }
  | { type: 'end' }
  | { type: 'skipTurn'; deadline: number }
