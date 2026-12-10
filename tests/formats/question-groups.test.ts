import { describe, it, expect } from 'vitest'
import { groupQuestions, type ThemeQuestionItem } from '@/formats/question-groups'
import type { FormatId } from '@/formats/types'

const q = (id: string, format: FormatId, summary: string, usedIn: string[] = []): ThemeQuestionItem =>
  ({ id, format, summary, points: 1, usedIn })

const ORDER = [
  { id: 'swap-face' as const, label: 'Swap Face' },
  { id: 'drapeaux' as const, label: 'Drapeaux' },
  { id: 'raciste' as const, label: 'Le jeu du raciste' },
]

const ITEMS = [
  q('1', 'drapeaux', 'Turquie'),
  q('2', 'raciste', 'Han Ying (Allemagne)', ['Soirée de Noël']),
  q('3', 'drapeaux', 'Côte d’Ivoire', ['Soirée de Noël']),
  q('4', 'drapeaux', 'Pérou'),
]

describe('groupQuestions', () => {
  it('regroupe par jeu dans l’ordre des jeux, sans les jeux vides', () => {
    const groups = groupQuestions(ITEMS, ORDER)
    expect(groups.map((g) => g.format)).toEqual(['drapeaux', 'raciste'])
    expect(groups[0]).toMatchObject({ label: 'Drapeaux', total: 3, unused: 2 })
    expect(groups[0].items.map((i) => i.id)).toEqual(['1', '3', '4'])
  })

  it('filtre les jamais utilisées ou les déjà utilisées, en gardant les compteurs', () => {
    const unused = groupQuestions(ITEMS, ORDER, 'unused')
    expect(unused[0].items.map((i) => i.id)).toEqual(['1', '4'])
    expect(unused[1]).toMatchObject({ format: 'raciste', items: [], total: 1, unused: 0 })
    const used = groupQuestions(ITEMS, ORDER, 'used')
    expect(used.flatMap((g) => g.items.map((i) => i.id))).toEqual(['3', '2'])
  })

  it('cherche sans accents ni casse, aussi dans les titres de quiz', () => {
    expect(groupQuestions(ITEMS, ORDER, 'all', 'cote').flatMap((g) => g.items.map((i) => i.id))).toEqual(['3'])
    expect(groupQuestions(ITEMS, ORDER, 'all', 'PEROU').flatMap((g) => g.items.map((i) => i.id))).toEqual(['4'])
    expect(groupQuestions(ITEMS, ORDER, 'all', 'noel').flatMap((g) => g.items.map((i) => i.id))).toEqual(['3', '2'])
    expect(groupQuestions(ITEMS, ORDER, 'unused', 'noel').flatMap((g) => g.items)).toEqual([])
  })
})
