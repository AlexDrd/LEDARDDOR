import { describe, expect, it } from 'vitest'
import { WHEEL_SEGMENTS, landingAngle, pickSegment, wheelEase, wheelLegend, wheelScoreChanges } from '@/lib/wheel'

const seg = (id: string) => WHEEL_SEGMENTS.find((s) => s.id === id)!

describe('roue des jokers', () => {
  it('pas de « Chrono serré » ; identifiants uniques', () => {
    expect(WHEEL_SEGMENTS.some((s) => /chrono/i.test(s.label))).toBe(false)
    expect(new Set(WHEEL_SEGMENTS.map((s) => s.id)).size).toBe(WHEEL_SEGMENTS.length)
  })
  it('tirage : toujours une case existante', () => {
    expect(pickSegment(() => 0)).toBe(0)
    expect(pickSegment(() => 0.999999)).toBe(WHEEL_SEGMENTS.length - 1)
  })
  it('la case tirée s’arrête sous l’aiguille du haut', () => {
    const n = WHEEL_SEGMENTS.length
    const slice = 360 / n
    for (let segment = 0; segment < n; segment++) {
      for (const spin of [1, 2, 37]) {
        // Angle de l'aiguille dans le repère du disque après rotation.
        const under = (((360 - (landingAngle(segment, spin) % 360)) % 360) + 360) % 360
        expect(Math.floor(under / slice)).toBe(segment)
      }
    }
  })
  it('ralentissement : 0 au départ, 1 à l’arrivée, borné', () => {
    expect(wheelEase(0)).toBe(0)
    expect(wheelEase(1)).toBe(1)
    expect(wheelEase(2)).toBe(1)
    expect(wheelEase(0.5)).toBeGreaterThan(0.9)
  })
  it('effets sur le score', () => {
    const teams = [{ id: 'a', score: 3 }, { id: 'b', score: 8 }, { id: 'c', score: 5 }]
    expect(wheelScoreChanges(seg('plus2'), 'a', teams)).toEqual([{ teamId: 'a', points: 2 }])
    expect(wheelScoreChanges(seg('moins1'), 'a', teams)).toEqual([{ teamId: 'a', points: -1 }])
    expect(wheelScoreChanges(seg('vol'), 'a', teams)).toEqual([{ teamId: 'a', points: 1 }, { teamId: 'b', points: -1 }])
    // L'équipe en tête vole la deuxième.
    expect(wheelScoreChanges(seg('vol'), 'b', teams)).toEqual([{ teamId: 'b', points: 1 }, { teamId: 'c', points: -1 }])
    expect(wheelScoreChanges(seg('double'), 'a', teams)).toEqual([])
  })
})

describe('légende de la roue', () => {
  it('une ligne par case différente, ×2 pour les doublons, bonus puis neutre puis malus', () => {
    const all = WHEEL_SEGMENTS.map((_, i) => i)
    const rows = wheelLegend(all)
    expect(rows.find((r) => r.segment.label === '1 Ortolan dans le gosier')?.count).toBe(2)
    expect(rows.reduce((n, r) => n + r.count, 0)).toBe(WHEEL_SEGMENTS.length)
    const tones = rows.map((r) => r.segment.tone)
    expect(tones.indexOf('malus')).toBeGreaterThan(tones.lastIndexOf('bonus'))
    // Une case tirée disparaît de la légende.
    const plus2 = WHEEL_SEGMENTS.findIndex((s) => s.id === 'plus2')
    expect(wheelLegend(all.filter((i) => i !== plus2)).some((r) => r.segment.id === 'plus2')).toBe(false)
  })
})
