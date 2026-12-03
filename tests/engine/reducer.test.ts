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
