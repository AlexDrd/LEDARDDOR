import { describe, expect, it } from 'vitest'
import { parsePreviewDraft, simulationButtons } from '@/client/preview-controls'
import type { PreviewResult } from '@/server/preview'

const teams = [
  { id: 'ta', name: 'Équipe A', color: '#f00', score: 0, players: 1, nicknames: [] },
  { id: 'tb', name: 'Équipe B', color: '#00f', score: 0, players: 1, nicknames: [] },
]
const result = (over: Partial<PreviewResult>): PreviewResult => ({
  snapshot: { teams } as unknown as PreviewResult['snapshot'],
  host: null, position: 1, total: 1, duel: null, ignored: 0,
  can: { win: false, teamAnswers: false, guess: false, duel: false },
  ...over,
})
const labels = (r: PreviewResult) => simulationButtons(r).map((b) => b.label)

describe('boutons de simulation de l’aperçu', () => {
  it('rien à simuler hors manche', () => expect(simulationButtons(result({}))).toEqual([]))

  it('rapidité : une équipe trouve', () => {
    const b = simulationButtons(result({ can: { win: true, teamAnswers: false, guess: false, duel: false } }))
    expect(b).toEqual([
      { label: 'Équipe A trouve', action: { type: 'win', team: 0 } },
      { label: 'Équipe B trouve', action: { type: 'win', team: 1 } },
    ])
  })

  it('vote d’équipe et Juste prix', () => {
    expect(labels(result({ can: { win: false, teamAnswers: true, guess: false, duel: false } }))).toEqual(['Les équipes répondent'])
    expect(labels(result({ can: { win: false, teamAnswers: false, guess: true, duel: false } }))).toEqual(['Proposer un prix'])
  })

  it('duel visages : un bouton par visage encore à trouver, raté, annuler', () => {
    const r = result({
      can: { win: false, teamAnswers: false, guess: false, duel: true },
      duel: { kind: 'faces', prompt: null, expected: 1, faces: [{ index: 0, name: 'Zidane', cited: true }, { index: 1, name: 'Mbappé', cited: false }] },
    })
    const b = simulationButtons(r)
    expect(b.map((x) => x.label)).toEqual(['Mbappé trouvé', 'Raté', 'Annuler le dernier'])
    expect(b[0].action).toEqual({ type: 'duel', ok: true, face: 1 })
    expect(b[1].action).toEqual({ type: 'duel', ok: false })
    expect(b[2].action).toEqual({ type: 'duelUndo' })
  })

  it('duel orthographe et calcul', () => {
    const list = result({ can: { win: false, teamAnswers: false, guess: false, duel: true }, duel: { kind: 'list', prompt: 'CHAT', expected: 0 } })
    expect(labels(list)).toEqual(['Bien écrit', 'Raté'])
    const race = result({ can: { win: false, teamAnswers: false, guess: false, duel: true }, duel: { kind: 'race', prompt: '6 × 7', expected: 0 } })
    expect(simulationButtons(race)).toEqual([
      { label: 'Équipe A trouve', action: { type: 'duel', ok: true, team: 0 } },
      { label: 'Équipe B trouve', action: { type: 'duel', ok: true, team: 1 } },
      { label: 'Personne', action: { type: 'duel', ok: false } },
    ])
  })
})

describe('brouillon de l’aperçu', () => {
  it('relit un brouillon valide', () =>
    expect(parsePreviewDraft(JSON.stringify({ format: 'duel', content: { a: 1 }, points: 3 }))).toEqual({ format: 'duel', content: { a: 1 }, points: 3 }))
  it('écarte un brouillon absent ou illisible', () => {
    expect(parsePreviewDraft(null)).toBeNull()
    expect(parsePreviewDraft('{pas du json')).toBeNull()
    expect(parsePreviewDraft(JSON.stringify({ format: 'inconnu', content: {} }))).toBeNull()
  })
  it('ignore des points invalides', () =>
    expect(parsePreviewDraft(JSON.stringify({ format: 'duel', content: {}, points: -2 }))).toEqual({ format: 'duel', content: {} }))
})
