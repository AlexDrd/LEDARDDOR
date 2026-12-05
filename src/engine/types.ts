export type ItemKind = 'question' | 'scores' | 'title'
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
  duels?: Record<string, { ok: boolean; face?: number }[]>
  /** Date.now() du dernier déplacement (compte à rebours de mémorisation). */
  stepStartedAt?: number
}
export type HostAction =
  | { type: 'start' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'toggleScores' }
  | { type: 'end' }
  | { type: 'skipTurn'; deadline: number }
