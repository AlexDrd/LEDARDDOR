import { describe, expect, it } from 'vitest'
import { earLevel } from '@/lib/ear'
import { EAR_TARGET, TARGET_LUFS, levelSound, loudness } from '@/lib/loudness'

const RATE = 48000
const tone = (amplitude: number, seconds = 2, shape: (t: number) => number = () => 1) =>
  Float32Array.from({ length: RATE * seconds }, (_, i) => amplitude * shape(i / RATE) * Math.sin((2 * Math.PI * 997 * i) / RATE))
const peak = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0)

describe('même volume pour tous les sons', () => {
  it('mesure de la norme : un son pur à 997 Hz et pleine échelle vaut -3 LUFS', () => {
    expect(loudness([tone(1)], RATE)).toBeCloseTo(-3.01, 1)
    expect(loudness([tone(1), tone(1)], RATE)).toBeCloseTo(-3.01, 1)
  })
  it('les blancs ne comptent pas', () => {
    expect(loudness([tone(0.5, 4, (t) => (t < 2 ? 1 : 0))], RATE)).toBeCloseTo(loudness([tone(0.5)], RATE), 0)
  })
  it('un son trop fort baisse, un son trop faible monte : même force, sans saturer', () => {
    // Le faible a de grosses crêtes (petits coups brefs), comme une voix.
    const quiet = tone(0.95, 3, (t) => (t % 0.25 < 0.01 ? 1 : 0.12))
    const heard = [tone(0.95), tone(0.06), quiet].map((s) => {
      levelSound([s], RATE)
      expect(peak(s)).toBeLessThanOrEqual(0.971)
      return loudness([s], RATE)
    })
    expect(Math.max(...heard) - Math.min(...heard)).toBeLessThan(2.5)
    // Un son pur est « étroit » : l'oreille le fait monter, de 4 dB au plus.
    for (const l of heard) expect(Math.abs(l - TARGET_LUFS)).toBeLessThan(4.7)
  })
  it('passages faibles et forts d’un même son rapprochés ; un silence reste un silence', () => {
    const s = tone(0.5, 6, (t) => (t < 2 ? 1 : t < 4 ? 0.2 : 0.001))
    levelSound([s], RATE)
    const part = (from: number, to: number) => loudness([s.slice(from * RATE, to * RATE)], RATE)
    expect(part(0.5, 1.5) - part(2.5, 3.5)).toBeLessThan(7) // 14 dB au départ
    expect(part(0.5, 1.5) - part(2.5, 3.5)).toBeGreaterThan(2)
    expect(part(0.5, 1.5) - part(4.7, 5.7)).toBeGreaterThan(35)
  })
  it('à mesure égale, un son perçant et étalé paraît plus fort qu’un son étroit : il est baissé', () => {
    // Plein de sons purs entre 400 et 6000 Hz.
    const hiss = Float32Array.from({ length: RATE * 2 }, (_, i) => Array.from({ length: 40 }, (_, k) => 0.02 * Math.sin((2 * Math.PI * 400 * 15 ** (k / 39) * i) / RATE + k * k)).reduce((s, x) => s + x, 0))
    const whistle = tone(0.3)
    expect(earLevel([hiss], RATE) - loudness([hiss], RATE)).toBeGreaterThan(earLevel([whistle], RATE) - loudness([whistle], RATE) + 8)
    for (const s of [hiss, whistle]) levelSound([s], RATE)
    expect(loudness([hiss], RATE)).toBeLessThan(loudness([whistle], RATE) - 5)
    expect(loudness([whistle], RATE)).toBeGreaterThan(TARGET_LUFS + 2)
  })
  it('modèle de l’oreille : +6 dB en entrée, +6 dB mesurés ; un accord ordinaire arrive au niveau visé', () => {
    expect(earLevel([tone(0.4)], RATE) - earLevel([tone(0.2)], RATE)).toBeCloseTo(6.02, 1)
    const chord = Float32Array.from({ length: RATE * 2 }, (_, i) => [220, 440, 660, 880, 1320, 1760, 2640, 3520].reduce((s, f, k) => s + (0.3 / (k + 1)) * Math.sin((2 * Math.PI * f * i) / RATE), 0))
    levelSound([chord], RATE)
    expect(Math.abs(earLevel([chord], RATE) - EAR_TARGET)).toBeLessThan(0.5)
  })
  it('très court : réglé aussi ; presque muet ou vide : laissé tel quel', () => {
    const short = tone(0.9, 0.2)
    levelSound([short], RATE)
    expect(Math.abs(loudness([short], RATE) - TARGET_LUFS)).toBeLessThan(4.7)
    const hiss = tone(0.001)
    const before = peak(hiss)
    levelSound([hiss], RATE)
    expect(peak(hiss)).toBe(before)
    expect(() => levelSound([new Float32Array(0)], RATE)).not.toThrow()
  })
})
