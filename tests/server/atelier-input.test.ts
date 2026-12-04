import { describe, expect, it } from 'vitest'
import { FORMAT_IDS } from '@/formats/registry'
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
  it('accepte le format juste-prix', () =>
    expect(parseInput(SaveQuestionInput, { themeId: id, format: 'juste-prix', content: {}, points: 1 }, 'q').format).toBe('juste-prix'))
  it('accepte le format duel', () =>
    expect(parseInput(SaveQuestionInput, { themeId: id, format: 'duel', content: {}, points: 1 }, 'q').format).toBe('duel'))
  it('accepte le format drapeaux', () =>
    expect(parseInput(SaveQuestionInput, { themeId: id, format: 'drapeaux', content: {}, points: 1 }, 'q').format).toBe('drapeaux'))
  it('accepte le format comparaison', () =>
    expect(parseInput(SaveQuestionInput, { themeId: id, format: 'comparaison', content: {}, points: 1 }, 'q').format).toBe('comparaison'))
  it('accepte le format classement', () =>
    expect(parseInput(SaveQuestionInput, { themeId: id, format: 'classement', content: {}, points: 1 }, 'q').format).toBe('classement'))
  it("l'énumération des formats correspond à FORMAT_IDS", () =>
    expect([...SaveQuestionInput.shape.format.options]).toEqual([...FORMAT_IDS]))
})
