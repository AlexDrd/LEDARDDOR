export type ItemKind = 'question' | 'scores' | 'title'
export interface ItemMeta {
  id: string
  kind: ItemKind
  steps: number
  speed?: { openStep: number; revealStep: number }
  team?: { rounds: { openStep: number; revealStep: number }[]; seconds: number }
}
export interface RoundState {
  key: string
  status: 'open' | 'closed'
  team?: { index: number; deadline: number | null; revealed: boolean }
}
export interface GameState {
  phase: 'lobby' | 'playing' | 'ended'
  index: number
  step: number
  overlay: 'scores' | null
  round: RoundState | null
  scored?: string[]
}
export type HostAction =
  | { type: 'start' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'toggleScores' }
  | { type: 'end' }
