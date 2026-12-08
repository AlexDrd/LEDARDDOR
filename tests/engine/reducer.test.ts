import { describe, it, expect } from 'vitest'
import { initialState, reduceHost, applyWin } from '@/engine/reducer'
import type { GameState, ItemMeta } from '@/engine/types'

const items: ItemMeta[] = [
  { id: 't', kind: 'title', steps: 1 },
  { id: 'q1', kind: 'question', steps: 3, speed: { openStep: 0, revealStep: 1 } },
  { id: 's', kind: 'scores', steps: 1 },
]
const none: ReadonlySet<string> = new Set()
const run = (s: GameState, t: 'start' | 'next' | 'prev' | 'toggleScores' | 'end', won = none) =>
  reduceHost(s, { type: t }, items, won)

describe('reduceHost', () => {
  it('start ouvre la partie sur le premier élément', () => {
    const s = run(initialState(), 'start')
    expect(s).toMatchObject({ phase: 'playing', index: 0, step: 0, round: null })
  })

  it('next entre dans q1 et ouvre la manche', () => {
    const s = run(run(initialState(), 'start'), 'next')
    expect(s.index).toBe(1)
    expect(s.step).toBe(0)
    expect(s.round).toEqual({ key: 'q1', status: 'open' })
  })

  it('next sur q1 révèle et ferme la manche sans gagnant', () => {
    const s = run(run(run(initialState(), 'start'), 'next'), 'next')
    expect(s.step).toBe(1)
    expect(s.round).toEqual({ key: 'q1', status: 'closed' })
  })

  it('applyWin ferme et saute à la révélation', () => {
    const at0 = run(run(initialState(), 'start'), 'next')
    const snapshot = JSON.stringify(at0)
    const s = applyWin(at0, 'q1', items)
    expect(s.step).toBe(1)
    expect(s.round).toEqual({ key: 'q1', status: 'closed' })
    expect(JSON.stringify(at0)).toBe(snapshot)
  })

  it('applyWin sur une autre clé ne change rien', () => {
    const at0 = run(run(initialState(), 'start'), 'next')
    expect(applyWin(at0, 'autre', items)).toBe(at0)
  })

  it('prev sur une question gagnée la garde fermée', () => {
    const won = new Set(['q1'])
    const at0 = run(run(initialState(), 'start'), 'next')
    const won1 = applyWin(at0, 'q1', items)
    const s = run(won1, 'prev', won)
    expect(s.step).toBe(0)
    expect(s.round?.status).toBe('closed')
  })

  it('toggleScores pendant une manche ouverte la laisse ouverte', () => {
    const at0 = run(run(initialState(), 'start'), 'next')
    const on = run(at0, 'toggleScores')
    expect(on.overlay).toBe('scores')
    expect(on.round).toEqual({ key: 'q1', status: 'open' })
    const off = run(on, 'toggleScores')
    expect(off.overlay).toBeNull()
    expect(off.step).toBe(at0.step)
    expect(off.round).toEqual(at0.round)
  })

  it('nextFrom : avance seulement depuis l’élément et l’étape donnés', () => {
    const at = run(run(initialState(), 'start'), 'next') // q1, étape 0
    expect(reduceHost(at, { type: 'nextFrom', index: 1, step: 1 }, items, none)).toBe(at)
    expect(reduceHost(at, { type: 'nextFrom', index: 1, step: 0 }, items, none)).toMatchObject({ index: 1, step: 1 })
  })

  it('goTo saute à l’étape 0 de l’élément ; furthest garde le plus loin atteint', () => {
    const s = run(run(run(run(initialState(), 'start'), 'next'), 'next'), 'next') // q1 étape 2
    const back = reduceHost(s, { type: 'goTo', index: 0 }, items, none)
    expect(back).toMatchObject({ index: 0, step: 0, furthest: 1 })
    expect(reduceHost(back, { type: 'goTo', index: 9 }, items, none)).toBe(back)
  })

  it('goTo fresh efface jugements et manches comptées des éléments visés seulement', () => {
    const s: GameState = {
      ...run(initialState(), 'start'),
      duels: { q1: [{ ok: true }], s: [{ ok: false }] },
      scored: ['q1', 'q1#0', 's'],
      duelTimer: { key: 'q1', expected: 1, deadline: 1 },
    }
    const r = reduceHost(s, { type: 'goTo', index: 1, end: 1, fresh: true }, items, new Set(['q1#0']))
    expect(r.duels).toEqual({ s: [{ ok: false }] })
    expect(r.scored).toEqual(['s'])
    expect(r.duelTimer).toBeUndefined()
  })

  it('next après le dernier élément termine la partie', () => {
    let s = run(initialState(), 'start')
    for (let i = 0; i < 6; i++) s = run(s, 'next')
    expect(s.phase).toBe('ended')
    expect(s.round).toBeNull()
    expect(run(s, 'next')).toBe(s)
  })

  it('prev au tout début ne bouge pas', () => {
    const s0 = run(initialState(), 'start')
    expect(run(s0, 'prev')).toEqual(s0)
  })
})

describe('reduceHost, manches équipe', () => {
  const teamItems: ItemMeta[] = [
    {
      id: 'c',
      kind: 'question',
      steps: 5,
      team: { rounds: [{ openStep: 1, revealStep: 2 }, { openStep: 3, revealStep: 4 }], seconds: 20 },
    },
  ]
  const go = (s: GameState, t: 'start' | 'next' | 'prev' | 'toggleScores', now: number) =>
    reduceHost(s, { type: t }, teamItems, none, now)

  it('cycle complet ouverture, révélation, retour, manche suivante', () => {
    let s = go(initialState(), 'start', 0)
    expect(s.round).toBeNull()
    s = go(s, 'next', 1000)
    expect(s.round).toEqual({ key: 'c#0', status: 'open', team: { index: 0, deadline: 21000, revealed: false } })
    s = go(s, 'toggleScores', 5000)
    expect(s.round?.team?.deadline).toBe(21000)
    s = go(go(s, 'toggleScores', 5000), 'next', 6000)
    expect(s.round).toEqual({ key: 'c#0', status: 'closed', team: { index: 0, deadline: null, revealed: true } })
    expect(s.scored).toEqual(['c#0'])
    s = go(s, 'prev', 7000)
    expect(s.round).toEqual({ key: 'c#0', status: 'closed', team: { index: 0, deadline: null, revealed: false } })
    expect(s.scored).toEqual(['c#0'])
    s = go(go(s, 'next', 8000), 'next', 9000)
    expect(s.round).toMatchObject({ key: 'c#1', status: 'open' })
  })

  it('un état ancien sans scored reste accepté', () => {
    const old: GameState = { phase: 'playing', index: 0, step: 0, overlay: null, round: null }
    expect(go(old, 'next', 0).round?.key).toBe('c#0')
  })
})
