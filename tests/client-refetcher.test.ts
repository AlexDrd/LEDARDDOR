import { describe, it, expect, vi } from 'vitest'
import { createRefetcher } from '@/client/refetcher'
import type { PublicSnapshot } from '@/engine/snapshot'

const snap = (version: number): PublicSnapshot => ({ code: 'A', version, serverNow: 0, phase: 'lobby', overlay: null, wheel: null, wheelSpins: {}, nextCode: null, teams: [], unassigned: [], current: null })
const deferred = () => {
  let resolve!: (s: PublicSnapshot) => void
  const promise = new Promise<PublicSnapshot>((r) => (resolve = r))
  return { promise, resolve }
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('createRefetcher', () => {
  it('rafale de déclenchements : au plus 2 fetch', async () => {
    const ds = [deferred(), deferred(), deferred()]
    let n = 0
    const r = createRefetcher(() => ds[n++].promise, () => {})
    for (let i = 0; i < 5; i++) r.trigger()
    expect(n).toBe(1)
    ds[0].resolve(snap(1))
    await tick()
    expect(n).toBe(2)
    ds[1].resolve(snap(2))
    await tick()
    expect(n).toBe(2)
  })
  it('une version récupérée plus ancienne ne remplace jamais une plus récente', async () => {
    let state: PublicSnapshot | null = null
    const versions = [5, 3]
    const r = createRefetcher(async () => snap(versions.shift()!), (m) => { state = m(state) })
    r.trigger(); await tick()
    r.trigger(); await tick()
    expect((state as PublicSnapshot | null)?.version).toBe(5)
  })
  it('une erreur de fetch ne bloque pas les suivants', async () => {
    let calls = 0
    const r = createRefetcher(async () => { if (calls++ === 0) throw new Error('x'); return snap(1) }, () => {})
    r.trigger(); await tick()
    r.trigger(); await tick()
    expect(calls).toBe(2)
  })
})

describe('createRefetcher : reprise réseau', () => {
  it('réessaie avec un délai croissant (1 s, 2 s, 4 s…) plafonné à 10 s puis réinitialise', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      let failUntil = 6
      const got: number[] = []
      const r = createRefetcher(
        async () => { calls++; if (calls <= failUntil) throw new Error('x'); return snap(calls) },
        (m) => got.push(m(null).version),
      )
      r.trigger()
      await vi.advanceTimersByTimeAsync(0)
      expect(calls).toBe(1)
      await vi.advanceTimersByTimeAsync(999); expect(calls).toBe(1)
      await vi.advanceTimersByTimeAsync(1); expect(calls).toBe(2)
      await vi.advanceTimersByTimeAsync(2000); expect(calls).toBe(3)
      await vi.advanceTimersByTimeAsync(4000); expect(calls).toBe(4)
      await vi.advanceTimersByTimeAsync(8000); expect(calls).toBe(5)
      await vi.advanceTimersByTimeAsync(9999); expect(calls).toBe(5)
      await vi.advanceTimersByTimeAsync(1); expect(calls).toBe(6)
      await vi.advanceTimersByTimeAsync(10000); expect(calls).toBe(7) // plafonné à 10 s, succès
      expect(got).toEqual([7])
      await vi.advanceTimersByTimeAsync(60000)
      expect(calls).toBe(7) // plus de reprise après succès
      // le délai est réinitialisé : nouvel échec -> 1 s
      failUntil = 8
      r.trigger()
      await vi.advanceTimersByTimeAsync(0); expect(calls).toBe(8)
      await vi.advanceTimersByTimeAsync(1000); expect(calls).toBe(9)
    } finally { vi.useRealTimers() }
  })
  it('shouldRetry=false arrête les reprises ; dispose aussi', async () => {
    vi.useFakeTimers()
    try {
      let calls = 0
      const r = createRefetcher(async () => { calls++; throw new Error('gone') }, () => {}, { shouldRetry: () => false })
      r.trigger()
      await vi.advanceTimersByTimeAsync(30000)
      expect(calls).toBe(1)
      let n = 0
      const r2 = createRefetcher(async () => { n++; throw new Error('x') }, () => {})
      r2.trigger()
      await vi.advanceTimersByTimeAsync(0)
      r2.dispose()
      await vi.advanceTimersByTimeAsync(30000)
      expect(n).toBe(1)
    } finally { vi.useRealTimers() }
  })
  it('jamais deux requêtes en vol pendant les reprises', async () => {
    vi.useFakeTimers()
    try {
      let inflight = 0, max = 0, calls = 0
      const r = createRefetcher(async () => {
        inflight++; max = Math.max(max, inflight)
        await new Promise((res) => setTimeout(res, 500))
        inflight--; if (calls++ < 3) throw new Error('x'); return snap(1)
      }, () => {})
      for (let i = 0; i < 10; i++) { r.trigger(); await vi.advanceTimersByTimeAsync(300) }
      await vi.advanceTimersByTimeAsync(60000)
      expect(max).toBe(1)
    } finally { vi.useRealTimers() }
  })
})
