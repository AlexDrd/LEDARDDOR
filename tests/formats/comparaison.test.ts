import { describe, expect, it } from 'vitest'
import { comparaison, pairWinner, type ComparaisonContent } from '@/formats/comparaison/definition'
import { getFormat } from '@/formats/registry'
import { buildMetas } from '@/server/projection'

const item = (name: string, value: number) => ({ name, image: `${name}.jpg`, value, source: 'https://example.org/x' })
const c: ComparaisonContent = {
  prompt: 'Lequel est le plus grand ?', direction: 'max', unit: 'm', seconds: 20,
  pairs: [{ a: item('Tour Eiffel', 330), b: item('Big Ben', 96) }, { a: item('X', 5), b: item('Y', 5) }],
  note: 'secret',
}

describe('format Comparaison', () => {
  it('schéma : accepte un contenu valide', () => expect(comparaison.schema.safeParse(c).success).toBe(true))
  it('schéma : refuse les contenus invalides', () => {
    const bad = (o: object) => comparaison.schema.safeParse({ ...c, ...o }).success
    expect(bad({ pairs: [] })).toBe(false)
    expect(bad({ pairs: Array(11).fill(c.pairs[0]) })).toBe(false)
    expect(bad({ seconds: 4 })).toBe(false)
    expect(bad({ seconds: 121 })).toBe(false)
    expect(bad({ pairs: [{ a: item('A', NaN), b: item('B', 1) }] })).toBe(false)
    expect(bad({ pairs: [{ a: { ...item('A', 1), source: 'ftp://x' }, b: item('B', 1) }] })).toBe(false)
    expect(bad({ prompt: '' })).toBe(false)
  })
  it('pairWinner', () => {
    expect(pairWinner(c, 0)).toBe('A')
    expect(pairWinner({ ...c, direction: 'min' }, 0)).toBe('B')
    expect(pairWinner(c, 1)).toBe('both')
  })
  it('team.score et isValid', () => {
    const t = comparaison.team!
    expect(t.score(c, 1, 'A')).toBe(1)
    expect(t.score(c, 1, 'B')).toBe(1)
    expect(t.score(c, 0, 'A')).toBe(1)
    expect(t.score(c, 0, 'B')).toBe(0)
    expect(t.isValid(c, 0, 'A')).toBe(true)
    expect(t.isValid(c, 0, 'C')).toBe(false)
    expect(t.isValid(c, 0, '')).toBe(false)
  })
  it('manches et étapes', () => {
    expect(comparaison.team!.rounds(c)).toEqual([{ openStep: 1, revealStep: 2 }, { openStep: 3, revealStep: 4 }])
    expect(comparaison.team!.seconds(c)).toBe(20)
    expect(typeof comparaison.steps === 'function' && comparaison.steps(c)).toBe(5)
  })
  it('liste blanche étape 0 et 1', () => {
    expect(comparaison.publicView(c, 0)).toEqual({ prompt: c.prompt })
    const v = comparaison.publicView(c, 1) as Record<string, unknown>
    expect(v.a).toEqual({ name: 'Tour Eiffel', image: 'Tour Eiffel.jpg' })
    expect(v).toMatchObject({ pairIndex: 0, pairCount: 2 })
    expect(v).not.toHaveProperty('winner')
    expect(v).not.toHaveProperty('unit')
    expect(v).not.toHaveProperty('note')
  })
  it('étape 2 : valeurs et gagnant', () => {
    const v = comparaison.publicView(c, 2) as { a: Record<string, unknown>; unit: string; winner: string }
    expect(v.a).toEqual({ name: 'Tour Eiffel', image: 'Tour Eiffel.jpg', value: 330 })
    expect(v.unit).toBe('m')
    expect(v.winner).toBe('A')
    expect(JSON.stringify(v)).not.toContain('example.org')
  })
  it('hostView et summary', () => {
    const h = comparaison.hostView(c)
    expect(h.answer.split('\n')[0]).toBe('1. A — Tour Eiffel 330 m / Big Ben 96 m')
    expect(h.notes).toContain('secret')
    expect(h.notes).toContain('https://example.org/x')
    expect(comparaison.summary(c)).toBe('Lequel est le plus grand ? (2 paires)')
  })
  it('enregistré ; buildMetas', () => {
    expect(getFormat('comparaison').id).toBe('comparaison')
    const m = buildMetas([{ id: 'i', position: 0, kind: 'question', label: null, question: { id: 'q', format: 'comparaison', content: c, points: 1 } }])[0]
    expect(m.steps).toBe(5)
    expect(m.team?.seconds).toBe(20)
    expect(m.team?.rounds).toHaveLength(2)
  })
})
