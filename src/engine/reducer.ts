import type { GameState, HostAction, ItemMeta, RoundState } from './types'

export function initialState(): GameState {
  return { phase: 'lobby', index: -1, step: 0, overlay: null, round: null }
}

function computeRound(
  index: number,
  step: number,
  items: ItemMeta[],
  wonKeys: ReadonlySet<string>,
): RoundState | null {
  const item = items[index]
  if (!item?.speed) return null
  const key = item.id
  const { openStep, revealStep } = item.speed
  if (wonKeys.has(key) || step >= revealStep) return { key, status: 'closed' }
  return { key, status: step >= openStep ? 'open' : 'closed' }
}

function moveTo(
  s: GameState,
  index: number,
  step: number,
  items: ItemMeta[],
  wonKeys: ReadonlySet<string>,
): GameState {
  return { ...s, index, step, round: computeRound(index, step, items, wonKeys) }
}

function ended(s: GameState): GameState {
  return { ...s, phase: 'ended', round: null }
}

export function reduceHost(
  s: GameState,
  a: HostAction,
  items: ItemMeta[],
  wonKeys: ReadonlySet<string>,
): GameState {
  switch (a.type) {
    case 'toggleScores':
      return { ...s, overlay: s.overlay === 'scores' ? null : 'scores' }
    case 'start':
      if (s.phase !== 'lobby') return s
      if (items.length === 0) return ended(s)
      return moveTo({ ...s, phase: 'playing' }, 0, 0, items, wonKeys)
    case 'end':
      return s.phase === 'playing' ? ended(s) : s
    case 'next': {
      if (s.phase !== 'playing') return s
      const steps = items[s.index]?.steps ?? 1
      if (s.step < steps - 1) return moveTo(s, s.index, s.step + 1, items, wonKeys)
      if (s.index + 1 >= items.length) return ended(s)
      return moveTo(s, s.index + 1, 0, items, wonKeys)
    }
    case 'prev': {
      if (s.phase !== 'playing') return s
      if (s.step > 0) return moveTo(s, s.index, s.step - 1, items, wonKeys)
      if (s.index === 0) return s
      const prev = items[s.index - 1]
      return moveTo(s, s.index - 1, Math.max(0, prev.steps - 1), items, wonKeys)
    }
  }
}

export function applyWin(s: GameState, roundKey: string, items: ItemMeta[]): GameState {
  if (s.phase !== 'playing' || !s.round) return s
  if (s.round.key !== roundKey || s.round.status !== 'open') return s
  const speed = items[s.index]?.speed
  if (!speed) return s
  return {
    ...s,
    step: Math.max(s.step, speed.revealStep),
    round: { key: roundKey, status: 'closed' },
  }
}
