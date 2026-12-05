import { describe, expect, it } from 'vitest'
import { balanceTeams } from '@/engine/team-assign'

const counts = (teams: { id: string; count: number }[], placed: { teamId: string }[]) =>
  Object.fromEntries(teams.map((t) => [t.id, t.count + placed.filter((p) => p.teamId === t.id).length]))

describe('balanceTeams', () => {
  it('équilibre les équipes en complétant d’abord les plus petites', () => {
    const teams = [{ id: 'bleu', count: 3 }, { id: 'rouge', count: 0 }]
    const placed = balanceTeams(teams, ['a', 'b', 'c', 'd', 'e'], () => 0.5)
    expect(placed).toHaveLength(5)
    expect(counts(teams, placed)).toEqual({ bleu: 4, rouge: 4 })
  })
  it('place chaque joueur une seule fois', () => {
    const placed = balanceTeams([{ id: 'x', count: 0 }, { id: 'y', count: 0 }, { id: 'z', count: 0 }], ['1', '2', '3', '4', '5', '6', '7'])
    expect(placed.map((p) => p.playerId).sort()).toEqual(['1', '2', '3', '4', '5', '6', '7'])
    const c = counts([{ id: 'x', count: 0 }, { id: 'y', count: 0 }, { id: 'z', count: 0 }], placed)
    expect(Math.max(...Object.values(c)) - Math.min(...Object.values(c))).toBeLessThanOrEqual(1)
  })
  it('mélange l’ordre des joueurs (hasard injecté)', () => {
    const teams = [{ id: 'bleu', count: 0 }, { id: 'rouge', count: 0 }]
    const a = balanceTeams(teams, ['a', 'b', 'c', 'd'], () => 0).map((p) => p.playerId)
    const b = balanceTeams(teams, ['a', 'b', 'c', 'd'], () => 0.99).map((p) => p.playerId)
    expect(a).not.toEqual(b)
  })
  it('sans joueur ou sans équipe : rien', () => {
    expect(balanceTeams([{ id: 'x', count: 0 }], [])).toEqual([])
    expect(balanceTeams([], ['a'])).toEqual([])
  })
})
