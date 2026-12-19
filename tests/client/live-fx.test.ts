import { describe, expect, it } from 'vitest'
import { crowdNeeded, crowdOn, foundBy, justFound, parseReaction, seenOf, waitingSince, type Vote } from '@/client/live-fx'
import { answerShown } from '@/engine/moments'
import type { PublicSnapshot } from '@/engine/snapshot'
import type { GameState, ItemMeta } from '@/engine/types'
import { isJingleWav } from '@/lib/jingle'
import { encodeWav } from '@/lib/wav'

type Round = NonNullable<PublicSnapshot['current']>['round']
const snap = (round: Round, over: Partial<PublicSnapshot> = {}, itemId = 'q1'): PublicSnapshot => ({
  code: 'ABCD', version: 1, serverNow: 0, phase: 'playing', overlay: null, wheel: null, wheelSpins: {}, nextCode: null, teams: [], unassigned: [],
  current: { itemId, kind: 'question', label: null, step: 0, stepStartedAt: 1000, steps: 3, view: null, round },
  ...over,
})
const open: Round = { status: 'open', winner: null }
const won: Round = { status: 'closed', winner: { teamId: 'a' } }
const team = (...right: string[]): Round => ({
  status: 'closed', winner: null,
  team: { deadline: null, answered: [], results: ['a', 'b'].map((teamId) => ({ teamId, answer: '1', correct: right.includes(teamId) })) },
})

describe('réactions des joueurs', () => {
  it('gros emoji : des personnes différentes, la même réaction, en peu de temps', () => {
    const v = (who: string, at: number, slot: Vote['slot'] = 'reaction-rire'): Vote => ({ who, slot, at })
    expect(crowdOn([v('a', 9000), v('b', 9500), v('c', 10_000)], 'reaction-rire', 10_000)).toBe(3)
    expect(crowdOn([v('a', 9000), v('a', 9500), v('a', 10_000)], 'reaction-rire', 10_000)).toBe(1) // spam d'une seule
    expect(crowdOn([v('a', 1000), v('b', 9500), v('c', 9500, 'reaction-bravo')], 'reaction-rire', 10_000)).toBe(1)
    expect([0, 2, 3, 12].map(crowdNeeded)).toEqual([2, 2, 3, 3])
  })
  it('message reçu : réactions inconnues écartées, quantité bornée', () => {
    expect(parseReaction({ who: 'x', taps: [{ reaction: 'reaction-rire', n: 999 }, { reaction: 'pirate', n: 1 }, null] })).toEqual({ who: 'x', taps: [{ slot: 'reaction-rire', n: 6 }] })
    for (const bad of [null, {}, { who: 'x', taps: [] }, { who: 1, taps: [{ reaction: 'reaction-rire', n: 1 }] }]) expect(parseReaction(bad)).toBeNull()
  })
})

describe('cri d’équipe', () => {
  it('part quand la victoire arrive en direct, une seule fois', () => {
    expect(justFound(seenOf(snap(open)), seenOf(snap(won)))).toBe(true)
    expect(justFound(seenOf(snap(won)), seenOf(snap(won)))).toBe(false)
    // Gagnant connu un instant avant la fermeture de la manche : il ne repart pas à la fermeture.
    expect(justFound(seenOf(snap({ status: 'open', winner: { teamId: 'a' } })), seenOf(snap(won)))).toBe(false)
  })
  it('jamais en arrivant ou en revenant sur une question déjà gagnée', () => {
    expect(justFound(seenOf(snap(open, {}, 'q0')), seenOf(snap(won)))).toBe(false)
    expect(justFound(seenOf(snap({ status: 'closed', winner: null })), seenOf(snap(won)))).toBe(false)
  })
  it('vote d’équipe : seulement si une équipe est seule à avoir juste', () => {
    expect(foundBy(team('b'))).toBe('b')
    expect(foundBy(team('a', 'b'))).toBeNull()
    expect(foundBy(team())).toBeNull()
  })
  it('n’accepte qu’un WAV court', () => {
    expect(isJingleWav(encodeWav(new Float32Array(8000), 8000))).toBe(true)
    expect(isJingleWav(encodeWav(new Float32Array(8000 * 7), 8000))).toBe(false)
    expect(isJingleWav(new TextEncoder().encode('<script>'.repeat(20)).buffer as ArrayBuffer)).toBe(false)
    expect(isJingleWav(new ArrayBuffer(10))).toBe(false)
  })
})

describe('musique d’ascenseur', () => {
  it('attend seulement devant une question de rapidité ouverte', () => {
    expect(waitingSince(snap(open))).toBe(1000)
    expect(waitingSince(snap(won))).toBeNull()
    expect(waitingSince(snap({ ...open, team: { deadline: null, answered: [], results: null } }))).toBeNull()
    expect(waitingSince(snap(open, { overlay: 'scores' }))).toBeNull()
    expect(waitingSince(snap(open, { ambiance: { ascenseur: false } }))).toBeNull()
    expect(waitingSince(snap(open, { ambiance: { jingles: false } }))).toBe(1000)
  })
})

describe('moment des réactions', () => {
  const state = (o: Partial<GameState>): GameState => ({ phase: 'playing', index: 0, step: 0, overlay: null, round: null, ...o })
  const q = (o: Partial<ItemMeta>): ItemMeta => ({ id: 'q', kind: 'question', steps: 4, ...o })
  const speed = q({ speed: { openStep: 0, revealStep: 1 } })
  it('rapidité : une fois dévoilée', () => {
    expect(answerShown(state({ round: { key: 'q', status: 'open' } }), speed)).toBe(false)
    expect(answerShown(state({ step: 1, round: { key: 'q', status: 'closed' } }), speed)).toBe(true)
  })
  it('vote d’équipe, tours et duel', () => {
    const t = q({ team: { rounds: [], seconds: 10 } })
    expect(answerShown(state({ round: { key: 'q#0', status: 'closed', team: { index: 0, deadline: null, revealed: false } } }), t)).toBe(false)
    expect(answerShown(state({ round: { key: 'q#0', status: 'closed', team: { index: 0, deadline: null, revealed: true } } }), t)).toBe(true)
    const turns = q({ turns: { openStep: 1, revealStep: 2, seconds: 10 } })
    // Avant l'ouverture, la manche tour par tour est « fermée » : ce n'est pas une réponse.
    expect(answerShown(state({ step: 0, round: { key: 'q', status: 'closed' } }), turns)).toBe(false)
    expect(answerShown(state({ step: 2, round: { key: 'q', status: 'closed' } }), turns)).toBe(true)
    const duel = q({ duel: { playStep: 1, resultStep: 2 } })
    expect(answerShown(state({ step: 0 }), duel)).toBe(false)
    expect(answerShown(state({ step: 1, round: { key: 'q', status: 'closed' } }), duel)).toBe(true)
  })
  it('scores et cérémonie oui ; salon, annonce et partie fermée non', () => {
    expect(answerShown(state({}), q({ kind: 'scores' }))).toBe(true)
    expect(answerShown(state({}), q({ kind: 'intro' }))).toBe(false)
    expect(answerShown(state({ phase: 'lobby', index: -1 }), undefined)).toBe(false)
    expect(answerShown(state({ phase: 'ended' }), undefined)).toBe(true)
    expect(answerShown(state({ phase: 'ended', closed: true }), undefined)).toBe(false)
  })
})
