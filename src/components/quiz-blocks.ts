import type { FormatId } from '@/formats/types'
import { BOARD_SIZE } from '@/server/quiz-rows'

/**
 * Lignes de l'éditeur de quiz. Les jeux en tableau (6 drapeaux, 3 têtes) forment un seul bloc par tableau,
 * découpé comme à l'écran : questions consécutives du même jeu, par tableaux de BOARD_SIZE.
 * `start`..`end` : indices (inclus) des éléments du quiz.
 */
export type QuizBlock =
  | { kind: 'single'; index: number }
  | { kind: 'board'; format: FormatId; start: number; end: number }

/** `formats[i]` : jeu de l'élément i (null pour un titre, une pause scores ou une question supprimée). */
export function quizBlocks(formats: readonly (FormatId | null)[]): QuizBlock[] {
  const out: QuizBlock[] = []
  let i = 0
  while (i < formats.length) {
    const format = formats[i]
    const size = format ? BOARD_SIZE[format] : undefined
    if (!format || !size) { out.push({ kind: 'single', index: i++ }); continue }
    let end = i
    while (end - i + 1 < size && formats[end + 1] === format) end++
    out.push({ kind: 'board', format, start: i, end })
    i = end + 1
  }
  return out
}

const span = (b: QuizBlock): [number, number] => (b.kind === 'single' ? [b.index, b.index] : [b.start, b.end])

/** Échange le bloc `b` avec son voisin (`d` = -1 : vers le haut) ; inchangé au bord. */
export function moveBlock<T>(items: readonly T[], blocks: readonly QuizBlock[], b: number, d: -1 | 1): T[] {
  const other = b + d
  if (other < 0 || other >= blocks.length) return [...items]
  const [first, second] = d < 0 ? [other, b] : [b, other]
  const [s1, e1] = span(blocks[first])
  const [s2, e2] = span(blocks[second])
  return [...items.slice(0, s1), ...items.slice(s2, e2 + 1), ...items.slice(s1, e1 + 1), ...items.slice(e2 + 1)]
}
