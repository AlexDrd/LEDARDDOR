import { describe, expect, it } from 'vitest'
import { playerMode, roundWinnerId } from '@/client/player-mode'

const open = { status: 'open' as const, winner: null }
describe('playerMode', () => {
  it('rapidité : manche ouverte sans équipe ni tour ni duel', () => {
    expect(playerMode(open, false)).toBe('speed')
  })
  it('équipe : saisie disponible', () => {
    expect(playerMode({ ...open, team: {} }, true)).toBe('team')
    expect(playerMode({ ...open, team: {} }, false)).toBe('watch')
  })
  it('tour par tour sans saisie : regarder', () => {
    expect(playerMode({ ...open, turn: { teamId: 'a', history: [] } }, false)).toBe('watch')
  })
  it('duel : jamais de saisie de rapidité', () => {
    expect(playerMode({ ...open, duel: { winnerTeamId: null } }, false)).toBe('watch')
  })
  it('calcul mental ouvert aux téléphones : saisie de rapidité', () => {
    expect(playerMode({ ...open, duel: { winnerTeamId: null, phones: true } }, false)).toBe('speed')
  })
  it('manche fermée : gagnant', () => {
    expect(playerMode({ status: 'closed', winner: null }, false)).toBe('winner')
    expect(playerMode(null, false)).toBe('watch')
  })
})

describe('roundWinnerId', () => {
  it('duel : gagnant du duel', () => {
    expect(roundWinnerId({ status: 'closed', winner: null, duel: { winnerTeamId: 'b' } })).toBe('b')
    expect(roundWinnerId({ status: 'closed', winner: null, duel: { winnerTeamId: null } })).toBeUndefined()
  })
  it('tour par tour : dernière proposition exacte', () => {
    expect(roundWinnerId({ status: 'closed', winner: null, turn: { teamId: null, history: [{ teamId: 'c', verdict: 'exact' }] } })).toBe('c')
  })
})
