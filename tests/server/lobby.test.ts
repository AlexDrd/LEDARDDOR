import { describe, expect, it } from 'vitest'
import { currentLobbyCode, latestCode, lobbyCode } from '@/server/lobby'
import type { GameRow } from '@/server/store'

const game = (code: string, phase: 'lobby' | 'playing' | 'ended'): GameRow =>
  ({ id: code, code, quizId: 'q', hostChannel: 'h', version: 1, state: { phase } } as unknown as GameRow)

describe('lobbyCode', () => {
  it('aucune soirée : null', () => expect(lobbyCode([])).toBeNull())
  it('la plus récente au salon, même si une plus récente est en jeu', () => {
    expect(lobbyCode([game('A', 'playing'), game('B', 'lobby'), game('C', 'lobby')])).toBe('B')
  })
  it('aucune au salon : null', () => expect(lobbyCode([game('X', 'ended'), game('Y', 'playing')])).toBeNull())
})

describe('currentLobbyCode', () => {
  it('base injoignable : null, sans lever', async () => {
    const store = { listActiveGames: () => Promise.reject(new Error('panne')) }
    await expect(currentLobbyCode(store)).resolves.toBeNull()
  })
  it('renvoie le code de la soirée au salon', async () => {
    const store = { listActiveGames: () => Promise.resolve([game('Z', 'lobby')]) }
    await expect(currentLobbyCode(store)).resolves.toBe('Z')
  })
})

describe('latestCode (page /tv)', () => {
  it('la soirée ouverte la plus récente, au salon ou en jeu', () => {
    expect(latestCode([game('A', 'playing'), game('B', 'lobby')])).toBe('A')
  })
  it('aucune soirée ouverte : null', () => expect(latestCode([game('X', 'ended')])).toBeNull())
})
