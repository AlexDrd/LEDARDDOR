import { describe, it, expect } from 'vitest'
import { mergeSnapshot, type PublicSnapshot } from '@/engine/snapshot'

const snap = (version: number): PublicSnapshot => ({
  code: 'ABCD', version, serverNow: 0, phase: 'lobby', overlay: null, wheel: null, wheelSpins: {}, nextCode: null, teams: [], unassigned: [], current: null,
})

describe('mergeSnapshot', () => {
  it('null + v3 → v3', () => {
    expect(mergeSnapshot(null, snap(3)).version).toBe(3)
  })
  it('v5 + v4 → v5 (l\'ancienne est ignorée)', () => {
    const prev = snap(5)
    expect(mergeSnapshot(prev, snap(4))).toBe(prev)
  })
  it('v5 + v6 → v6', () => {
    expect(mergeSnapshot(snap(5), snap(6)).version).toBe(6)
  })
})
