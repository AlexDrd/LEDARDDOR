import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { maxSoundSeconds } from '@/lib/ambiance'

const made: { started: boolean; stopAt: number | null; gainTo: number | null }[] = []
class FakeContext {
  state = 'running'
  currentTime = 10
  sampleRate = 48000
  destination = {}
  createBufferSource() {
    const s = { started: false, stopAt: null as number | null, gainTo: null as number | null }
    made.push(s)
    return { buffer: null, connect: (x: unknown) => x, start: () => { s.started = true }, stop: (t: number) => { s.stopAt = t } }
  }
  createGain() {
    const s = made.at(-1)!
    return { gain: { setValueAtTime: () => {}, linearRampToValueAtTime: (v: number) => { s.gainTo = v } }, connect: (x: unknown) => x }
  }
  createWaveShaper() { return { connect: (x: unknown) => x } }
  async decodeAudioData() { return { numberOfChannels: 1, sampleRate: 48000, getChannelData: () => new Float32Array(100) } }
  async resume() {}
}
const ctx = new FakeContext()
vi.mock('@/client/audio', () => ({ unlockAudio: () => ctx }))

beforeEach(() => {
  made.length = 0
  vi.stubGlobal('fetch', async (u: string) => (u === '/api/ambiance' ? new Response(JSON.stringify({ 'son-relance': 5 })) : new Response(new ArrayBuffer(8))))
})
afterEach(() => vi.unstubAllGlobals())

describe('son d’une case de la roue', () => {
  it('joué à l’arrêt, puis éteint en fondu quand la roue s’en va', async () => {
    const { playCaseSound, preloadAmbiance, stopCaseSound } = await import('@/client/ambiance')
    await preloadAmbiance()
    playCaseSound('son-relance', null)
    expect(made).toEqual([{ started: true, stopAt: null, gainTo: null }])
    stopCaseSound()
    stopCaseSound()
    expect(made).toEqual([{ started: true, stopAt: 11, gainTo: 0 }])
  })
  it('rejoué : l’ancien s’éteint, jamais deux à la fois', async () => {
    const { playCaseSound } = await import('@/client/ambiance')
    playCaseSound('son-relance', null)
    playCaseSound('son-relance', null)
    expect(made.map((s) => [s.started, s.stopAt])).toEqual([[true, 11], [true, null]])
  })
  it('case sans son : silence, et rien à couper', async () => {
    const { playCaseSound } = await import('@/client/ambiance')
    playCaseSound('son-vol', null)
    expect(made).toEqual([])
  })
  it('une musique de case peut durer 30 secondes', () => {
    expect(maxSoundSeconds('son-relance')).toBe(30)
    expect(maxSoundSeconds('perdu')).toBe(15)
  })
})
