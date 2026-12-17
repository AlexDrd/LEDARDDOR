import { describe, expect, it } from 'vitest'
import { intermissionRows, standingLine } from '@/lib/intermission'
import type { TeamView } from '@/engine/snapshot'

const team = (id: string, score: number): TeamView => ({ id, name: id, color: '#fff', score, players: 1, nicknames: [] })

describe('intermissionRows', () => {
  it('classe du premier au dernier et révèle le dernier en premier', () => {
    const rows = intermissionRows([team('a', 3), team('b', 9), team('c', 5)])
    expect(rows.map((r) => r.team.id)).toEqual(['b', 'c', 'a'])
    expect(rows.map((r) => r.reveal)).toEqual([2, 1, 0])
    expect(rows.map((r) => r.behind)).toEqual([0, 4, 6])
    expect(rows.map((r) => r.leader)).toEqual([true, false, false])
  })

  it('gère les ex æquo', () => {
    const rows = intermissionRows([team('a', 7), team('b', 7), team('c', 2)])
    expect(rows.map((r) => r.rank)).toEqual([1, 1, 3])
    expect(standingLine(rows[0], rows)).toBe('À égalité en tête')
    expect(standingLine(rows[2], rows)).toBe('à 5 points de la tête')
  })

  it('personne en tête tant que tout le monde est à zéro', () => {
    const rows = intermissionRows([team('a', 0), team('b', 0)])
    expect(rows.every((r) => !r.leader)).toBe(true)
    expect(standingLine(rows[0], rows)).toBe('Tout reste à jouer')
  })

  it('singulier pour un point de retard', () => {
    const rows = intermissionRows([team('a', 4), team('b', 3)])
    expect(standingLine(rows[0], rows)).toBe('En tête de la soirée')
    expect(standingLine(rows[1], rows)).toBe('à 1 point de la tête')
  })
})
