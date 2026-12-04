import { describe, expect, it } from 'vitest'
import { clockOffset } from '@/client/clock'
import { remainingSeconds } from '@/components/Countdown'

describe('clockOffset', () => {
  it('écart serveur - client au moment de la réception', () => {
    expect(clockOffset(10_000, 4_000)).toBe(6_000)
    expect(clockOffset(4_000, 10_000)).toBe(-6_000)
    expect(clockOffset(5_000, 5_000)).toBe(0)
  })
  it('heure serveur absente ou illisible : pas de correction', () => {
    expect(clockOffset(undefined, 5_000)).toBe(0)
    expect(clockOffset(Number.NaN, 5_000)).toBe(0)
  })
  it('un téléphone en retard de 5 s voit quand même le bon compte à rebours', () => {
    const serverNow = 100_000
    const deadline = serverNow + 20_000
    const clientNow = serverNow - 5_000
    const offset = clockOffset(serverNow, clientNow)
    expect(remainingSeconds(deadline, clientNow)).toBe(25)
    expect(remainingSeconds(deadline, clientNow + offset)).toBe(20)
  })
})
