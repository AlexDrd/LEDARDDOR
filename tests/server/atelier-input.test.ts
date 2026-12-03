import { describe, expect, it } from 'vitest'
import { IdInput, InputError, NameInput, QuizItemsInput, SaveQuestionInput, parseInput } from '@/server/atelier-input'

const id = '11111111-1111-4111-8111-111111111111'

describe('atelier-input', () => {
  it('refuse un id qui n\'est pas un uuid', () => expect(() => parseInput(IdInput, 'x', 'id')).toThrow(InputError))
  it('refuse un nom vide', () => expect(() => parseInput(NameInput, '   ', 'nom')).toThrow(InputError))
  it('refuse un kind inconnu', () =>
    expect(() => parseInput(QuizItemsInput, [{ kind: 'hack' }], 'éléments')).toThrow(InputError))
  it('refuse une question sans questionId', () =>
    expect(() => parseInput(QuizItemsInput, [{ kind: 'question' }], 'éléments')).toThrow(InputError))
  it('accepte des éléments valides', () =>
    expect(parseInput(QuizItemsInput, [{ kind: 'title', label: 'a' }, { kind: 'question', questionId: id }], 'e')).toHaveLength(2))
  it('refuse des points négatifs ou non entiers', () => {
    for (const points of [-1, 1.5]) expect(() => parseInput(SaveQuestionInput, { themeId: id, format: 'swap-face', content: {}, points }, 'q')).toThrow(InputError)
  })
})
