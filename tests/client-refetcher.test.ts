import { describe, it, expect } from 'vitest'
import { createRefetcher } from '@/client/refetcher'
import type { PublicSnapshot } from '@/engine/snapshot'

const snap = (version: number): PublicSnapshot => ({ code: 'A', version, phase: 'lobby', overlay: null, teams: [], current: null })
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
