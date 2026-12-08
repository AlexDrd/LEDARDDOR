import { describe, expect, it } from 'vitest'
import { decisiveElimination, duelControls, gridColumns, heartsArray } from '@/formats/duel/view-logic'

describe('heartsArray', () => {
  it('remplit les vies restantes puis les cœurs perdus', () => {
    expect(heartsArray(2, 3)).toEqual([true, true, false])
    expect(heartsArray(0, 2)).toEqual([false, false])
    expect(heartsArray(3, 3)).toEqual([true, true, true])
  })
  it('ne perd jamais de cœur plein', () => {
    expect(heartsArray(4, 3)).toHaveLength(4)
  })
})

describe('gridColumns', () => {
  it('30 visages : 8 colonnes sur 4 rangées (les plus grandes cases sur une télé)', () => {
    expect(gridColumns(30)).toBe(8)
    expect(Math.ceil(30 / gridColumns(30))).toBe(4)
  })
  it('jamais plus de 5 rangées ni de 10 colonnes, de 4 à 30', () => {
    for (let n = 4; n <= 30; n++) {
      expect(gridColumns(n)).toBeLessThanOrEqual(10)
      expect(Math.ceil(n / gridColumns(n))).toBeLessThanOrEqual(5)
    }
  })
  it('cas limites', () => {
    expect(gridColumns(4)).toBe(4) // une rangée de 4 grandes cases
    expect(gridColumns(0)).toBe(1)
  })
})

describe('duelControls', () => {
  const base = { status: 'open' as const, expected: 2, sent: null, busy: false }
  it('actifs sur une manche ouverte', () => {
    expect(duelControls(base)).toEqual({ visible: true, canJudge: true, canUndo: true })
  })
  it('désactivés pendant l’envoi', () => {
    expect(duelControls({ ...base, busy: true })).toEqual({ visible: true, canJudge: false, canUndo: false })
  })
  it('désactivés tant que expected n’a pas changé, réactivés ensuite', () => {
    expect(duelControls({ ...base, sent: 2 }).canJudge).toBe(false)
    expect(duelControls({ ...base, sent: 2, expected: 3 }).canJudge).toBe(true)
    expect(duelControls({ ...base, sent: null }).canJudge).toBe(true)
  })
  it('annulation impossible sans jugement', () => {
    expect(duelControls({ ...base, expected: 0 })).toEqual({ visible: true, canJudge: true, canUndo: false })
  })
  it('masqué si la manche est fermée ou absente', () => {
    expect(duelControls({ ...base, status: 'closed' })).toEqual({ visible: false, canJudge: false, canUndo: false })
    expect(duelControls({ ...base, status: undefined, expected: null })).toEqual({ visible: false, canJudge: false, canUndo: false })
  })
})

describe('decisiveElimination', () => {
  const d = (lives: [number, number, number?], turn: string) => ({
    teams: lives.map((l, i) => ({ teamId: 'abc'[i], lives: l ?? 0, alive: (l ?? 0) > 0 })).filter((t, i) => lives[i] !== undefined),
    turnTeamId: turn,
  })
  it('❌ à la dernière vie face à une seule équipe restante : décisif', () => {
    expect(decisiveElimination(d([1, 2], 'a'), false)).toBe('a')
  })
  it('✅ ou vies restantes : non décisif', () => {
    expect(decisiveElimination(d([1, 2], 'a'), true)).toBeNull()
    expect(decisiveElimination(d([2, 2], 'a'), false)).toBeNull()
  })
  it('trois équipes en vie : non décisif', () => {
    expect(decisiveElimination(d([1, 2, 2], 'a'), false)).toBeNull()
  })
  it('sans duel : null', () => {
    expect(decisiveElimination(null, false)).toBeNull()
  })
})
