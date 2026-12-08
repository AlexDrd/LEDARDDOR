import type { GameState, HostAction, ItemMeta, RoundState } from './types'

export function initialState(): GameState {
  return { phase: 'lobby', index: -1, step: 0, overlay: null, round: null }
}

function computeTeamRound(
  item: ItemMeta & { team: NonNullable<ItemMeta['team']> },
  step: number,
  current: RoundState | null,
  closedKeys: ReadonlySet<string>,
  now: number,
): RoundState | null {
  const { rounds, seconds } = item.team
  for (let i = 0; i < rounds.length; i++) {
    const { openStep, revealStep } = rounds[i]
    const key = `${item.id}#${i}`
    if (step >= openStep && step < revealStep) {
      if (closedKeys.has(key)) {
        return { key, status: 'closed', team: { index: i, deadline: null, revealed: false } }
      }
      const deadline =
        current?.key === key && current.team ? current.team.deadline : now + seconds * 1000
      return { key, status: 'open', team: { index: i, deadline, revealed: false } }
    }
    const nextOpen = i + 1 < rounds.length ? rounds[i + 1].openStep : Infinity
    if (step >= revealStep && step < nextOpen) {
      return { key, status: 'closed', team: { index: i, deadline: null, revealed: true } }
    }
  }
  return null
}

function computeTurnRound(
  item: ItemMeta & { turns: NonNullable<ItemMeta['turns']> },
  step: number,
  current: RoundState | null,
  closedKeys: ReadonlySet<string>,
  now: number,
): RoundState {
  const { openStep, revealStep, seconds } = item.turns
  const key = item.id
  const same = current?.key === key && current.turn ? current.turn : null
  if (step >= openStep && step < revealStep && !closedKeys.has(key)) {
    return { key, status: 'open', turn: { n: same?.n ?? 0, deadline: same?.deadline ?? now + seconds * 1000 } }
  }
  return { key, status: 'closed', turn: { n: same?.n ?? 0, deadline: null } }
}

function computeDuelRound(
  item: ItemMeta & { duel: NonNullable<ItemMeta['duel']> },
  step: number,
  closedKeys: ReadonlySet<string>,
): RoundState | null {
  const { playStep, resultStep } = item.duel
  const key = item.id
  if (step < playStep) return null
  return { key, status: step < resultStep && !closedKeys.has(key) ? 'open' : 'closed' }
}

function computeRound(
  index: number,
  step: number,
  items: ItemMeta[],
  current: RoundState | null,
  closedKeys: ReadonlySet<string>,
  now: number,
): RoundState | null {
  const item = items[index]
  if (item?.duel) return computeDuelRound({ ...item, duel: item.duel }, step, closedKeys)
  if (item?.turns) return computeTurnRound({ ...item, turns: item.turns }, step, current, closedKeys, now)
  if (item?.team) return computeTeamRound({ ...item, team: item.team }, step, current, closedKeys, now)
  if (!item?.speed) return null
  const key = item.id
  const { openStep, revealStep } = item.speed
  if (closedKeys.has(key) || step >= revealStep) return { key, status: 'closed' }
  return { key, status: step >= openStep ? 'open' : 'closed' }
}

function moveTo(
  s: GameState,
  index: number,
  step: number,
  items: ItemMeta[],
  closedKeys: ReadonlySet<string>,
  now: number,
): GameState {
  const closed = new Set([...closedKeys, ...(s.scored ?? [])])
  const round = computeRound(index, step, items, s.round, closed, now)
  const next: GameState = { ...s, index, step, round, stepStartedAt: now, furthest: Math.max(s.furthest ?? s.index, index) }
  if (round?.team?.revealed && !(s.scored ?? []).includes(round.key)) {
    next.scored = [...(s.scored ?? []), round.key]
  }
  const reveal = items[index]?.turns?.revealStep
  if (round?.turn && reveal !== undefined && step >= reveal && !(next.scored ?? []).includes(round.key)) {
    next.scored = [...(next.scored ?? []), round.key]
  }
  const duelResult = items[index]?.duel?.resultStep
  if (round && duelResult !== undefined && step >= duelResult && !(next.scored ?? []).includes(round.key)) {
    next.scored = [...(next.scored ?? []), round.key]
  }
  return next
}

function ended(s: GameState): GameState {
  return { ...s, phase: 'ended', round: null }
}

export function reduceHost(
  s: GameState,
  a: HostAction,
  items: ItemMeta[],
  closedKeys: ReadonlySet<string>,
  now: number = Date.now(),
): GameState {
  switch (a.type) {
    case 'toggleScores':
      return { ...s, overlay: s.overlay === 'scores' ? null : 'scores' }
    case 'start':
      if (s.phase !== 'lobby') return s
      if (items.length === 0) return ended(s)
      return moveTo({ ...s, phase: 'playing' }, 0, 0, items, closedKeys, now)
    case 'skipTurn': {
      const item = items[s.index]
      if (s.phase !== 'playing' || !item?.turns || !s.round?.turn || s.round.status !== 'open' || s.round.key !== item.id) return s
      // Échéance périmée (le tour a déjà changé) : ne rien faire, pour ne jamais sauter deux équipes.
      if (s.round.turn.deadline !== a.deadline) return s
      return { ...s, round: { ...s.round, turn: { n: s.round.turn.n + 1, deadline: now + item.turns.seconds * 1000 } } }
    }
    case 'end':
      return s.phase === 'playing' ? ended(s) : s
    case 'next': {
      if (s.phase !== 'playing') return s
      const steps = items[s.index]?.steps ?? 1
      if (s.step < steps - 1) return moveTo(s, s.index, s.step + 1, items, closedKeys, now)
      if (s.index + 1 >= items.length) return ended(s)
      return moveTo(s, s.index + 1, 0, items, closedKeys, now)
    }
    case 'goTo': {
      if (s.phase !== 'playing' || !Number.isInteger(a.index) || a.index < 0 || a.index >= items.length) return s
      if (!a.fresh) return moveTo(s, a.index, 0, items, closedKeys, now)
      const end = Math.min(items.length - 1, Math.max(a.index, a.end ?? a.index))
      const ids = new Set(items.slice(a.index, end + 1).map((it) => it.id))
      const mine = (key: string) => ids.has(key.split('#')[0])
      const keep = <T,>(rec: Record<string, T> | undefined) => (rec ? Object.fromEntries(Object.entries(rec).filter(([k]) => !mine(k))) : rec)
      const base: GameState = {
        ...s,
        round: null,
        duels: keep(s.duels),
        guesses: keep(s.guesses),
        scored: s.scored?.filter((k) => !mine(k)),
        duelTimer: s.duelTimer && mine(s.duelTimer.key) ? undefined : s.duelTimer,
      }
      // Les manches de rapidité déjà gagnées restent fermées (la victoire est enregistrée à part, une seule par manche).
      const speedIds = new Set(items.filter((it) => it.speed).map((it) => it.id))
      const fresh = new Set([...closedKeys].filter((k) => !mine(k) || speedIds.has(k.split('#')[0])))
      return moveTo(base, a.index, 0, items, fresh, now)
    }
    case 'nextFrom':
      if (s.phase !== 'playing' || s.index !== a.index || s.step !== a.step) return s
      return reduceHost(s, { type: 'next' }, items, closedKeys, now)
    case 'prev': {
      if (s.phase !== 'playing') return s
      if (s.step > 0) return moveTo(s, s.index, s.step - 1, items, closedKeys, now)
      if (s.index === 0) return s
      const prev = items[s.index - 1]
      return moveTo(s, s.index - 1, Math.max(0, prev.steps - 1), items, closedKeys, now)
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
