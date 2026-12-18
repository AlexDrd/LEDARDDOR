import { describe, expect, it } from 'vitest'
import { DEFAULT_WHEEL, landingAngle, pickSegment, wheelAfterLaunch, wheelEase, wheelLegend, wheelPool, wheelScoreChanges, wheelSegments, wheelWaitsFor, type WheelConfig } from '@/lib/wheel'
import { checkWheelConfig } from '@/lib/wheel-config'
import { parseWheelPreview } from '@/client/wheel-draft'
import { orphanFiles } from '@/server/wheel'

const WHEEL_SEGMENTS = wheelSegments(DEFAULT_WHEEL)
const seg = (id: string) => WHEEL_SEGMENTS.find((s) => s.id === id)!

describe('roue des jokers', () => {
  it('pas de « Chrono serré » ; identifiants uniques', () => {
    expect(WHEEL_SEGMENTS.some((s) => /chrono/i.test(s.label))).toBe(false)
    expect(new Set(WHEEL_SEGMENTS.map((s) => s.id)).size).toBe(WHEEL_SEGMENTS.length)
  })
  it('tirage : toujours une case existante', () => {
    expect(pickSegment(() => 0, WHEEL_SEGMENTS.length)).toBe(0)
    expect(pickSegment(() => 0.999999, WHEEL_SEGMENTS.length)).toBe(WHEEL_SEGMENTS.length - 1)
  })
  it('la case tirée s’arrête sous l’aiguille du haut', () => {
    const n = WHEEL_SEGMENTS.length
    const slice = 360 / n
    for (let segment = 0; segment < n; segment++) {
      for (const spin of [1, 2, 37]) {
        // Angle de l'aiguille dans le repère du disque après rotation.
        const under = (((360 - (landingAngle(segment, spin, n) % 360)) % 360) + 360) % 360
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
    const rows = wheelLegend(DEFAULT_WHEEL, all)
    expect(rows.find((r) => r.segment.label === '1 Ortolan dans le gosier')?.count).toBe(2)
    expect(rows.reduce((n, r) => n + r.count, 0)).toBe(WHEEL_SEGMENTS.length)
    const tones = rows.map((r) => r.segment.tone)
    expect(tones.indexOf('malus')).toBeGreaterThan(tones.lastIndexOf('bonus'))
    // Une case tirée reste dans la légende, à rayer.
    const plus2 = WHEEL_SEGMENTS.findIndex((s) => s.id === 'plus2')
    const after = wheelLegend(DEFAULT_WHEEL, all.filter((i) => i !== plus2))
    expect(after).toHaveLength(rows.length)
    expect(after.find((r) => r.segment.id === 'plus2')?.count).toBe(0)
    // L'une des deux cases Ortolan tirée : il en reste une, rien à rayer.
    expect(wheelLegend(DEFAULT_WHEEL, all.slice(1)).find((r) => r.segment.id === 'plus1')?.count).toBe(1)
  })
  it('les cases tirées quittent la roue ; toutes tirées, elle est remise à neuf', () => {
    const all = WHEEL_SEGMENTS.map((_, i) => i)
    expect(wheelPool(DEFAULT_WHEEL).pool).toEqual(all)
    expect(wheelPool(DEFAULT_WHEEL, [WHEEL_SEGMENTS[3].id, WHEEL_SEGMENTS[0].id]).pool).toEqual(all.filter((i) => i !== 0 && i !== 3))
    expect(wheelPool(DEFAULT_WHEEL, WHEEL_SEGMENTS.map((s) => s.id))).toEqual({ pool: all, drawn: [] })
  })
  it('réglage « les cases restent » : seule la relance quitte la roue relancée', () => {
    const config = { ...DEFAULT_WHEEL, removeDrawn: false }
    const relance = WHEEL_SEGMENTS.findIndex((s) => s.id === 'relance')
    expect(wheelPool(config, ['plus2']).pool).toHaveLength(WHEEL_SEGMENTS.length)
    expect(wheelPool(config, ['plus2', 'relance'], 'relance').pool).toEqual(WHEEL_SEGMENTS.map((_, i) => i).filter((i) => i !== relance))
  })
})

describe('roue réglée dans l’Atelier', () => {
  const withCases = (cases: WheelConfig['cases']) => ({ ...DEFAULT_WHEEL, cases })
  const plus1 = DEFAULT_WHEEL.cases[0]
  it('exemplaires d’une même case répartis autour du disque, jamais côte à côte', () => {
    const ids = WHEEL_SEGMENTS.map((s) => s.case)
    expect(ids).toHaveLength(12)
    ids.forEach((id, i) => expect(id).not.toBe(ids[(i + 1) % ids.length]))
    expect(WHEEL_SEGMENTS.filter((s) => s.case === 'plus1').map((s) => s.id)).toEqual(['plus1', 'plus1#2'])
  })
  it('la roue d’origine est valable ; un texte absent prend sa valeur d’origine', () => {
    expect(checkWheelConfig(DEFAULT_WHEEL)).toEqual({ ok: true, config: DEFAULT_WHEEL })
    const texts = Object.fromEntries(Object.entries(DEFAULT_WHEEL.texts).filter(([k]) => k !== 'wait'))
    expect(checkWheelConfig({ ...DEFAULT_WHEEL, texts })).toEqual({ ok: true, config: DEFAULT_WHEEL })
  })
  it('erreurs dites en clair, avec la case concernée', () => {
    const error = (v: unknown) => { const r = checkWheelConfig(v); return r.ok ? null : r.error }
    expect(error(withCases([plus1, { ...plus1, id: 'x', label: ' ' }]))).toBe('Case 2 : Il manque le nom.')
    expect(error(withCases([plus1, { ...plus1, id: 'x', label: 'Zéro', effect: { kind: 'points', points: 0 } }]))).toContain('Case 2 (Zéro)')
    expect(error(withCases([]))).toContain('au moins 2 cases')
    expect(error(withCases([{ ...plus1, effect: { kind: 'respin' } }]))).toContain('ne relance pas')
    expect(error(withCases([plus1, plus1]))).toContain('même identifiant')
    expect(error(withCases([plus1, { ...plus1, id: '../x' }]))).not.toBeNull()
    expect(error({ ...DEFAULT_WHEEL, texts: { ...DEFAULT_WHEEL.texts, spin: '' } })).toContain('ne peut pas être vide')
    expect(error({})).not.toBeNull()
  })
  it('ménage : seulement les fichiers des cases supprimées', () => {
    expect(orphanFiles(['roue', 'singe', 'relance', 'coupable', 'roue-vol', 'son-vol', 'roue-cancienne', 'son-cancienne'], DEFAULT_WHEEL)).toEqual(['roue-cancienne', 'son-cancienne'])
  })
  it('essai : ignore un brouillon illisible', () => {
    expect(parseWheelPreview('{')).toBeNull()
    expect(parseWheelPreview(JSON.stringify({ config: withCases([]), view: 'tv', media: 0 }))).toBeNull()
    expect(parseWheelPreview(JSON.stringify({ config: DEFAULT_WHEEL, view: 'phone', media: 2 }))).toEqual({ config: DEFAULT_WHEEL, view: 'phone', media: 2 })
  })
  it('chacun son tour : on attend ses coéquipiers, puis un nouveau tour commence', () => {
    const team = ['a', 'b']
    let launched = wheelAfterLaunch([], 'a', team)
    expect(wheelWaitsFor(launched, 'a', team)).toEqual(['b'])
    expect(wheelWaitsFor(launched, 'b', team)).toEqual([])
    launched = wheelAfterLaunch(wheelAfterLaunch(launched, 'x', ['x', 'y']), 'b', team)
    expect([wheelWaitsFor(launched, 'a', team), wheelWaitsFor(launched, 'b', team)]).toEqual([[], []])
    launched = wheelAfterLaunch(launched, 'b', team)
    expect(wheelWaitsFor(launched, 'b', team)).toEqual(['a'])
    expect(wheelWaitsFor(launched, 'a', team)).toEqual([])
    expect(wheelWaitsFor(launched, 'x', ['x', 'y'])).toEqual(['y']) // l'autre équipe garde son propre tour
    expect(wheelWaitsFor(['seul'], 'seul', ['seul'])).toEqual([])
  })
})
