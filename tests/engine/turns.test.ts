import { describe, expect, it } from 'vitest'
import { applyGuess, expireTurn, turnTeamId } from '@/engine/turns'
import { reduceHost } from '@/engine/reducer'
import type { GameState, ItemMeta } from '@/engine/types'

const items: ItemMeta[] = [
  { id: 'aaaaaa', kind: 'question', steps: 5, turns: { openStep: 1, revealStep: 2, seconds: 60 } },
  { id: 'bbbbbb', kind: 'question', steps: 5, turns: { openStep: 1, revealStep: 2, seconds: 60 } },
]
const none = new Set<string>()
const playing = (now = 1000): GameState => {
  const s = reduceHost({ phase: 'lobby', index: -1, step: 0, overlay: null, round: null }, { type: 'start' }, items, none, now)
  return reduceHost(s, { type: 'next' }, items, none, now)
}

describe('turnTeamId', () => {
  it('tourne sur les équipes, décalé par l’index', () => {
    const t = ['a', 'b', 'c']
    expect([0, 1, 2, 3].map((n) => turnTeamId(t, 0, n))).toEqual(['a', 'b', 'c', 'a'])
    expect(turnTeamId(t, 1, 0)).toBe('b')
    expect(turnTeamId(t, 2, 2)).toBe('b')
  })
})

describe('reducer tour par tour', () => {
  it('ouvre la manche à l’étape 1', () => {
    const s = playing(1000)
    expect(s.round).toEqual({ key: 'aaaaaa', status: 'open', turn: { n: 0, deadline: 61000 } })
  })
  it('étape 0 : fermée', () => {
    const s = reduceHost({ phase: 'lobby', index: -1, step: 0, overlay: null, round: null }, { type: 'start' }, items, none, 1000)
    expect(s.round).toEqual({ key: 'aaaaaa', status: 'closed', turn: { n: 0, deadline: null } })
  })
  it('skipTurn passe au tour suivant', () => {
    const s = reduceHost(playing(1000), { type: 'skipTurn', deadline: 61000 }, items, none, 5000)
    expect(s.round?.turn).toEqual({ n: 1, deadline: 65000 })
    expect(s.step).toBe(1)
  })
  it('skipTurn : échéance périmée : ne change rien', () => {
    const s = playing(1000)
    expect(reduceHost(s, { type: 'skipTurn', deadline: 999 }, items, none, 5000)).toBe(s)
    const once = reduceHost(s, { type: 'skipTurn', deadline: 61000 }, items, none, 5000)
    expect(reduceHost(once, { type: 'skipTurn', deadline: 61000 }, items, none, 5000)).toBe(once)
  })
  it('skipTurn sans manche ouverte ne change rien', () => {
    const s = reduceHost({ phase: 'lobby', index: -1, step: 0, overlay: null, round: null }, { type: 'start' }, items, none, 1000)
    expect(reduceHost(s, { type: 'skipTurn', deadline: 61000 }, items, none, 2000)).toBe(s)
  })
  it('clé fermée : manche fermée', () => {
    const s = reduceHost(playing(), { type: 'prev' }, items, none)
    const back = reduceHost(s, { type: 'next' }, items, new Set(['aaaaaa']))
    expect(back.round?.status).toBe('closed')
    expect(back.round?.turn?.deadline).toBeNull()
  })
  it('une fois la révélation atteinte, la manche reste fermée au retour (sans gagnant), n conservé', () => {
    const s = reduceHost(playing(1000), { type: 'skipTurn', deadline: 61000 }, items, none, 5000)
    const rev = reduceHost(s, { type: 'next' }, items, none, 9000)
    expect(rev.scored).toContain('aaaaaa')
    const back = reduceHost(rev, { type: 'prev' }, items, none, 9500)
    expect(back.round).toMatchObject({ status: 'closed', turn: { n: 1, deadline: null } })
  })
  it('une proposition exacte marque la manche comme jouée', () => {
    const won = applyGuess(playing(), 'aaaaaa', 't', 600, 'exact', 2000, 60)
    expect(won.scored).toEqual(['aaaaaa'])
    const back = reduceHost(reduceHost(won, { type: 'prev' }, items, none, 3000), { type: 'next' }, items, none, 4000)
    expect(back.round?.status).toBe('closed')
  })
  it('après une victoire, prev puis next garde la manche fermée et les propositions', () => {
    const won = applyGuess(playing(), 'aaaaaa', 't', 600, 'exact', 2000, 60)
    expect(won.round?.status).toBe('closed')
    const wins = new Set(['aaaaaa'])
    const back = reduceHost(reduceHost(won, { type: 'prev' }, items, wins, 3000), { type: 'next' }, items, wins, 4000)
    expect(back.round?.status).toBe('closed')
    expect(back.guesses).toEqual({ aaaaaa: [{ teamId: 't', value: 600 }] })
  })
})

describe('applyGuess', () => {
  it('une proposition fausse passe au tour suivant avec une nouvelle échéance', () => {
    const s = applyGuess(playing(), 'aaaaaa', 'a', 100, 'plus', 5000, 60)
    expect(s.round).toMatchObject({ status: 'open', turn: { n: 1, deadline: 65000 } })
  })
  it('exacte : ferme la manche', () => {
    const s = applyGuess(playing(), 'aaaaaa', 'a', 600, 'exact', 5000, 60)
    expect(s.round).toMatchObject({ status: 'closed', turn: { n: 0, deadline: null } })
  })
  it('exacte avec revealStep : passe directement à l’écran du juste prix', () => {
    const s = applyGuess(playing(), 'aaaaaa', 'a', 600, 'exact', 5000, 60, 2)
    expect(s).toMatchObject({ step: 2, stepStartedAt: 5000, round: { status: 'closed' } })
    expect(applyGuess(playing(), 'aaaaaa', 'a', 100, 'plus', 5000, 60, 2).step).toBe(playing().step)
  })
  it('l’historique s’accumule', () => {
    let s = applyGuess(playing(), 'aaaaaa', 'a', 100, 'plus', 5000, 60)
    s = applyGuess(s, 'aaaaaa', 'b', 900, 'moins', 6000, 60)
    expect(s.guesses?.aaaaaa).toEqual([{ teamId: 'a', value: 100 }, { teamId: 'b', value: 900 }])
  })
  it('manche fermée ou autre clé : inchangé', () => {
    const s = playing()
    expect(applyGuess(s, 'bbbbbb', 'a', 1, 'plus', 5000, 60)).toBe(s)
  })
})

describe('expireTurn', () => {
  it('rien avant l’échéance (même référence)', () => {
    const s = playing(1000)
    expect(expireTurn(s, 61000, 60)).toBe(s)
  })
  it('passe une seule fois après', () => {
    const s = playing(1000)
    const s2 = expireTurn(s, 61001, 60)
    expect(s2.round?.turn).toEqual({ n: 1, deadline: 121001 })
    expect(expireTurn(s2, 61002, 60)).toBe(s2)
  })
  it('rien si la manche est fermée', () => {
    const s = applyGuess(playing(1000), 'aaaaaa', 'a', 600, 'exact', 2000, 60)
    expect(expireTurn(s, 999999, 60)).toBe(s)
  })
})
