import { describe, expect, it } from 'vitest'
import { remainingSeconds } from '@/components/Countdown'

describe('remainingSeconds', () => {
  it('arrondit au supérieur', () => {
    expect(remainingSeconds(10_000, 9_001)).toBe(1)
    expect(remainingSeconds(10_000, 0)).toBe(10)
  })
  it('ne descend pas sous zéro', () => {
    expect(remainingSeconds(10_000, 10_000)).toBe(0)
    expect(remainingSeconds(10_000, 20_000)).toBe(0)
  })
})
