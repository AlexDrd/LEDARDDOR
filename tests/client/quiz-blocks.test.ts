import { describe, expect, it } from 'vitest'
import { moveBlock, quizBlocks } from '@/components/quiz-blocks'
import type { FormatId } from '@/formats/types'

const F = (s: string): (FormatId | null)[] => s.split('').map((c) => (c === 'D' ? 'drapeaux' : c === 'R' ? 'raciste' : c === 'S' ? 'swap-face' : null))

describe('blocs de l’éditeur de quiz', () => {
  it('les drapeaux consécutifs forment un tableau ; le reste, une ligne chacun', () => {
    expect(quizBlocks(F('SDDDDDDT'))).toEqual([
      { kind: 'single', index: 0 },
      { kind: 'board', format: 'drapeaux', start: 1, end: 6 },
      { kind: 'single', index: 7 },
    ])
  })
  it('au-delà de 6 drapeaux, un second tableau (comme à l’écran)', () => {
    expect(quizBlocks(F('DDDDDDDD'))).toEqual([
      { kind: 'board', format: 'drapeaux', start: 0, end: 5 },
      { kind: 'board', format: 'drapeaux', start: 6, end: 7 },
    ])
  })
  it('têtes du jeu du raciste : tableaux de 3 ; un jeu différent coupe la série', () => {
    expect(quizBlocks(F('RRRRDD'))).toEqual([
      { kind: 'board', format: 'raciste', start: 0, end: 2 },
      { kind: 'board', format: 'raciste', start: 3, end: 3 },
      { kind: 'board', format: 'drapeaux', start: 4, end: 5 },
    ])
  })
  it('déplace un tableau entier d’un cran', () => {
    const items = ['s', 'd1', 'd2', 't']
    const blocks = quizBlocks(F('SDDT'))
    expect(moveBlock(items, blocks, 1, -1)).toEqual(['d1', 'd2', 's', 't'])
    expect(moveBlock(items, blocks, 1, 1)).toEqual(['s', 't', 'd1', 'd2'])
    expect(moveBlock(items, blocks, 0, -1)).toEqual(items)
    expect(moveBlock(items, blocks, 2, 1)).toEqual(items)
  })
})
