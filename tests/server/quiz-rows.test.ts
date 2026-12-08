import { describe, expect, it } from 'vitest'
import { buildOutline, drapeauxPage, withFlagBoards, withIntros } from '@/server/quiz-rows'
import type { QuizItemRow } from '@/server/store'
import type { FormatId } from '@/formats/types'

const q = (id: string, format: FormatId, content: unknown = {}): QuizItemRow =>
  ({ id, position: 0, kind: 'question', label: null, question: { id: `q-${id}`, format, content, points: 1 } })
const title = (id: string): QuizItemRow => ({ id, position: 0, kind: 'title', label: 'Bienvenue', question: null })
const scores = (id: string): QuizItemRow => ({ id, position: 0, kind: 'scores', label: null, question: null })

describe('withIntros', () => {
  it('annonce chaque nouveau jeu, une seule fois par série', () => {
    const rows = withIntros([title('t'), q('a', 'swap-face'), q('b', 'swap-face'), scores('s'), q('c', 'swap-face'), q('d', 'drapeaux'), q('e', 'drapeaux')])
    expect(rows.map((r) => r.id)).toEqual(['t', 'intro:a', 'a', 'b', 's', 'c', 'intro:d', 'd', 'e'])
    const intro = rows[1]
    expect(intro).toMatchObject({ kind: 'intro', label: 'Swap Face', question: null, intro: { format: 'swap-face' } })
  })
  it('un duel d’une autre variante est un autre jeu', () => {
    const rows = withIntros([q('a', 'duel', { variant: 'calcul' }), q('b', 'duel', { variant: 'calcul' }), q('c', 'duel', { variant: 'visages' })])
    expect(rows.map((r) => r.id)).toEqual(['intro:a', 'a', 'b', 'intro:c', 'c'])
    expect(rows[3].intro).toEqual({ format: 'duel', variant: 'visages' })
  })
  it('quiz vide : rien à annoncer', () => {
    expect(withIntros([])).toEqual([])
  })
})

describe('drapeauxPage', () => {
  const flag = (id: string, country: string) => q(id, 'drapeaux', { countryCode: '', country, aliases: [], flagImage: `${id}.png` })
  // 8 drapeaux à la suite : pages de 6 puis 2 ; un autre jeu avant et après.
  const rows = withIntros([q('x', 'swap-face'), ...Array.from({ length: 8 }, (_, i) => flag(`f${i}`, `Pays ${i}`)), q('y', 'swap-face')])
  const at = (id: string) => rows.findIndex((r) => r.id === id)

  it('premier drapeau : case 1 sur 6, page 1 sur 2, rien de trouvé avant', () => {
    expect(drapeauxPage(rows, at('f0'))).toEqual({ slot: 0, size: 6, number: 1, count: 2, done: [] })
  })
  it('les drapeaux précédents de la page sont rendus avec leur pays', () => {
    expect(drapeauxPage(rows, at('f2'))?.done).toEqual([{ flagImage: 'f0.png', country: 'Pays 0' }, { flagImage: 'f1.png', country: 'Pays 1' }])
  })
  it('deuxième page : repart de zéro, taille réduite au reste', () => {
    expect(drapeauxPage(rows, at('f7'))).toEqual({ slot: 1, size: 2, number: 2, count: 2, done: [{ flagImage: 'f6.png', country: 'Pays 6' }] })
  })
  it('pas un drapeau : null', () => {
    expect(drapeauxPage(rows, at('x'))).toBeNull()
  })
})

describe('withFlagBoards', () => {
  const flags = (n: number) => Array.from({ length: n }, (_, i) => q(`f${i}`, 'drapeaux', { flagImage: `f${i}.png`, country: `Pays ${i}` }))
  it('un tableau vide avant le premier drapeau de chaque tableau de 6', () => {
    const rows = withFlagBoards(withIntros([title('t'), ...flags(8), scores('s')]))
    expect(rows.map((r) => r.id)).toEqual(['t', 'intro:f0', 'board:f0', 'f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'board:f6', 'f6', 'f7', 's'])
    expect(rows[2]).toMatchObject({ kind: 'intro', question: null, intro: { format: 'drapeaux', board: { number: 1, count: 2, size: 6 } } })
    expect(rows[9].intro?.board).toEqual({ number: 2, count: 2, size: 2 })
  })
  it('les tableaux vides ne coupent pas la série (pages et drapeaux déjà joués)', () => {
    const rows = withFlagBoards(flags(8))
    const at = (id: string) => drapeauxPage(rows, rows.findIndex((r) => r.id === id))
    expect(at('f5')).toMatchObject({ slot: 5, size: 6, number: 1, count: 2 })
    expect(at('f7')).toMatchObject({ slot: 1, size: 2, number: 2, count: 2, done: [{ flagImage: 'f6.png', country: 'Pays 6' }] })
    expect(drapeauxPage(rows, 0)).toBeNull() // le tableau vide lui-même
  })
})

describe('buildOutline', () => {
  const flag = (id: string) => q(id, 'drapeaux', { countryCode: '', country: id, aliases: [], flagImage: `${id}.png` })
  it('un groupe par jeu (annonce et tableaux compris), un par titre ou scores', () => {
    const rows = withFlagBoards(withIntros([
      title('t'), q('a', 'swap-face'), q('b', 'swap-face'), ...Array.from({ length: 7 }, (_, i) => flag(`f${i}`)),
      scores('s'), q('c', 'duel', { variant: 'visages', lives: 1, seconds: 20, faces: [] }),
    ]))
    const out = buildOutline(rows)
    expect(out.map((g) => g.title)).toEqual(['Bienvenue', 'Swap Face', 'Drapeaux', 'Scores', 'Duel de visages'])
    const at = (id: string) => rows.findIndex((r) => r.id === id)
    expect(out[1]).toMatchObject({ start: at('intro:a'), end: at('b') })
    expect(out[1].items.map((it) => it.index)).toEqual([at('a'), at('b')])
    // Drapeaux : l'annonce, puis les tableaux et les 7 drapeaux dans le même groupe.
    expect(out[2]).toMatchObject({ start: at('intro:f0'), end: at('f6') })
    expect(out[2].items).toHaveLength(7)
    expect(out[4].start).toBe(at('intro:c'))
  })
  it('sans écrans d’annonce : les questions consécutives du même jeu restent groupées', () => {
    const out = buildOutline([q('a', 'swap-face'), q('b', 'swap-face'), q('c', 'drapeaux', { country: 'X' })])
    expect(out.map((g) => [g.start, g.end])).toEqual([[0, 1], [2, 2]])
  })
})
