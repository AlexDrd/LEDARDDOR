import { describe, it, expect } from 'vitest'
import { DRAFT_TTL_MS, afterSavePath, clearQuizDraft, safeReturnTo, saveQuizDraft, takeQuizDraft } from '@/client/quiz-draft'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const ITEMS = [{ kind: 'title' as const, label: 'Manche 1' }, { kind: 'question' as const, questionId: 'q1' }]

describe('brouillon du quiz', () => {
  it('rendu une seule fois, pour ce quiz seulement', () => {
    const s = memory()
    saveQuizDraft(s, 'A', ITEMS, 1000)
    expect(takeQuizDraft(s, 'B', 1000)).toBeNull()
    expect(takeQuizDraft(s, 'A', 2000)).toEqual(ITEMS)
    expect(takeQuizDraft(s, 'A', 2000)).toBeNull()
  })
  it('trop vieux, illisible ou effacé : ignoré', () => {
    const s = memory()
    saveQuizDraft(s, 'A', ITEMS, 0)
    expect(takeQuizDraft(s, 'A', DRAFT_TTL_MS + 1)).toBeNull()
    s.setItem('ledarddor:quiz-draft:A', '{pas du json')
    expect(takeQuizDraft(s, 'A')).toBeNull()
    saveQuizDraft(s, 'A', ITEMS)
    clearQuizDraft(s, 'A')
    expect(takeQuizDraft(s, 'A')).toBeNull()
  })
  it('stockage indisponible : pas d’erreur', () => {
    const broken = { getItem: () => { throw new Error('x') }, setItem: () => { throw new Error('x') }, removeItem: () => { throw new Error('x') } }
    expect(() => saveQuizDraft(broken, 'A', ITEMS)).not.toThrow()
    expect(takeQuizDraft(broken, 'A')).toBeNull()
  })
  it('retour après enregistrement : seulement vers un éditeur de quiz', () => {
    const id = '0b6a1c2e-3f4d-4e5f-8a9b-0c1d2e3f4a5b'
    expect(safeReturnTo(`/atelier/quiz/${id}`)).toBe(`/atelier/quiz/${id}`)
    expect(safeReturnTo('https://ailleurs.example/atelier/quiz/x')).toBeUndefined()
    expect(safeReturnTo('//ailleurs.example')).toBeUndefined()
    expect(safeReturnTo(undefined)).toBeUndefined()
  })
})

describe('après l’enregistrement d’une question', () => {
  it('thème par défaut ; quiz d’origine ; question créée depuis le quiz : ajoutée au retour', () => {
    expect(afterSavePath({ themeId: 't1', savedId: 'q1', created: true })).toBe('/atelier/themes/t1')
    expect(afterSavePath({ returnTo: '/atelier/quiz/z', themeId: 't1', savedId: 'q1', created: false })).toBe('/atelier/quiz/z')
    expect(afterSavePath({ returnTo: '/atelier/quiz/z', themeId: 't1', savedId: 'q1', created: true })).toBe('/atelier/quiz/z?ajout=q1')
  })
})
