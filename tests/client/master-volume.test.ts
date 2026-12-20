import { describe, expect, it, vi } from 'vitest'

/** Branchements : chaque nœud note sa sortie ; les gains notent leurs consignes. */
class Node { to: unknown = null; connect(x: unknown) { this.to = x; return x } }
class Gain extends Node {
  ramps: number[] = []
  gain = { value: 1, cancelScheduledValues: () => {}, setValueAtTime: () => {}, linearRampToValueAtTime: (v: number) => { this.ramps.push(v) } }
}
const sources: (Node & { buffer: unknown })[] = []
const ctx = {
  state: 'running', currentTime: 0, destination: 'haut-parleurs', resume: async () => {},
  createGain: () => new Gain(),
  createWaveShaper: () => new Node(),
  createBufferSource: () => { const s = Object.assign(new Node(), { buffer: null as unknown, start: () => {} }); sources.push(s); return s },
}
vi.mock('@/client/audio', () => ({ unlockAudio: () => ctx }))

describe('volume général', () => {
  it('règle les sons à venir et celui qui joue déjà', async () => {
    const { playBuffer, setMasterVolume } = await import('@/client/ambiance')
    setMasterVolume(40) // avant le premier son
    playBuffer(ctx as unknown as AudioContext, {} as AudioBuffer)
    const master = sources[0].to as Gain
    // Volume, mise à l'échelle, arrondi des crêtes, haut-parleurs.
    expect(((master.to as Node).to as Node).to).toBe('haut-parleurs')
    expect(master.gain.value).toBeCloseTo(0.4 ** 1.7)
    playBuffer(ctx as unknown as AudioContext, {} as AudioBuffer)
    expect(sources[1].to).toBe(master)
    setMasterVolume(100)
    expect(master.ramps).toEqual([1])
    setMasterVolume(200)
    expect(master.ramps[1]).toBeCloseTo(2 ** 1.7)
    setMasterVolume(0)
    expect(master.ramps[2]).toBe(0)
  })
})
