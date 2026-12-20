import { describe, expect, it } from 'vitest'
import { buildOutline, boardPage, withAutoProgramme, withBoards, withIntros, withProgramme } from '@/server/quiz-rows'
import { buildMetas } from '@/server/projection'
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

describe('withProgramme', () => {
  const programme = (label: string) => ({ ...title('p'), label })
  const games = [q('a', 'swap-face'), q('b', 'juste-prix'), q('c', 'swap-face'), q('d', 'duel', { variant: 'calcul' }), q('e', 'duel', { variant: 'visages' })]
  it('remplace le texte par les vrais jeux du quiz, chacun une fois, puis la roue', () => {
    const rows = withProgramme([title('t'), programme('Au programme : Duel Caïba · On Kombren Pas'), ...games])
    expect(rows[1].label).toBe('Au programme')
    expect(rows[1].programme?.map((g) => `${g.id} : ${g.title}`)).toEqual(['swap-face : Swap Face', 'juste-prix : Le Juste Prix', 'calcul : Calcul mental', 'visages : Duel de visages', 'roue : La Roue de la Fortune'])
    expect(rows[0].programme).toBeUndefined()
  })
  it('un autre titre reste un simple titre', () => {
    for (const label of ['Bienvenue', 'Au programmeur', 'La suite du programme']) expect(withProgramme([programme(label), ...games])[0].programme).toBeUndefined()
  })
})

describe('withAutoProgramme', () => {
  const ids = (rows: QuizItemRow[]) => withAutoProgramme(rows).map((r) => r.id)
  it('au début de tout quiz, après les titres d’ouverture, avec les jeux présents', () => {
    expect(ids([q('a', 'swap-face'), title('t')])).toEqual(['programme', 'a', 't'])
    expect(ids([title('t'), q('a', 'swap-face')])).toEqual(['t', 'programme', 'a'])
    expect(withProgramme(withAutoProgramme([q('a', 'drapeaux'), q('b', 'crossfit')]))[0].programme?.map((g) => g.id)).toEqual(['drapeaux', 'surprise', 'roue'])
  })
  it('déjà placé à la main : il garde sa place, jamais deux fois', () => {
    expect(ids([q('a', 'swap-face'), { ...title('p'), label: 'Au programme' }, q('b', 'drapeaux')])).toEqual(['a', 'p', 'b'])
  })
  it('sans question : rien à présenter', () => {
    expect(ids([])).toEqual([])
    expect(ids([title('t'), scores('s')])).toEqual(['t', 's'])
  })
})

describe('catégorie surprise', () => {
  it('une seule ligne au programme, sans nommer les jeux', () => {
    const rows = withProgramme([{ ...title('p'), label: 'Au programme' }, q('a', 'raciste'), q('b', 'swap-face'), q('c', 'crossfit')])
    expect(rows[0].programme?.map((g) => `${g.id} : ${g.title}`)).toEqual(['surprise : SURPRISE DU CHEF', 'swap-face : Swap Face', 'roue : La Roue de la Fortune'])
  })
  it('annoncée en deux temps, une seule fois quand les deux jeux se suivent', () => {
    const rows = withIntros([q('a', 'raciste'), q('b', 'crossfit', { photos: [], seconds: 10 }), q('c', 'swap-face'), q('d', 'crossfit', { photos: [], seconds: 10 })])
    expect(rows.filter((r) => r.intro).map((r) => [r.intro!.format, !!r.intro!.surprise])).toEqual([['raciste', true], ['crossfit', false], ['swap-face', false], ['crossfit', true]])
    expect(buildMetas(rows).slice(0, 3).map((m) => m.steps)).toEqual([2, 2, 1])
  })
})

describe('boardPage', () => {
  const flag = (id: string, country: string) => q(id, 'drapeaux', { countryCode: '', country, aliases: [], flagImage: `${id}.png` })
  // 8 drapeaux à la suite : pages de 6 puis 2 ; un autre jeu avant et après.
  const rows = withIntros([q('x', 'swap-face'), ...Array.from({ length: 8 }, (_, i) => flag(`f${i}`, `Pays ${i}`)), q('y', 'swap-face')])
  const at = (id: string) => rows.findIndex((r) => r.id === id)

  it('premier drapeau : case 1 sur 6, page 1 sur 2, rien de trouvé avant', () => {
    expect(boardPage(rows, at('f0'))).toEqual({ slot: 0, size: 6, number: 1, count: 2, done: [] })
  })
  it('les drapeaux précédents de la page sont rendus avec leur pays', () => {
    expect(boardPage(rows, at('f2'))?.done).toEqual([{ flagImage: 'f0.png', country: 'Pays 0' }, { flagImage: 'f1.png', country: 'Pays 1' }])
  })
  it('deuxième page : repart de zéro, taille réduite au reste', () => {
    expect(boardPage(rows, at('f7'))).toEqual({ slot: 1, size: 2, number: 2, count: 2, done: [{ flagImage: 'f6.png', country: 'Pays 6' }] })
  })
  it('pas un drapeau : null', () => {
    expect(boardPage(rows, at('x'))).toBeNull()
  })
})

describe('withBoards', () => {
  const flags = (n: number) => Array.from({ length: n }, (_, i) => q(`f${i}`, 'drapeaux', { flagImage: `f${i}.png`, country: `Pays ${i}` }))
  it('un tableau vide avant le premier drapeau de chaque tableau de 6', () => {
    const rows = withBoards(withIntros([title('t'), ...flags(8), scores('s')]))
    expect(rows.map((r) => r.id)).toEqual(['t', 'intro:f0', 'board:f0', 'f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'board:f6', 'f6', 'f7', 's'])
    expect(rows[2]).toMatchObject({ kind: 'intro', question: null, intro: { format: 'drapeaux', board: { number: 1, count: 2, size: 6 } } })
    expect(rows[9].intro?.board).toEqual({ number: 2, count: 2, size: 2 })
  })
  it('les tableaux vides ne coupent pas la série (pages et drapeaux déjà joués)', () => {
    const rows = withBoards(flags(8))
    const at = (id: string) => boardPage(rows, rows.findIndex((r) => r.id === id))
    expect(at('f5')).toMatchObject({ slot: 5, size: 6, number: 1, count: 2 })
    expect(at('f7')).toMatchObject({ slot: 1, size: 2, number: 2, count: 2, done: [{ flagImage: 'f6.png', country: 'Pays 6' }] })
    expect(boardPage(rows, 0)).toBeNull() // le tableau vide lui-même
  })
})

describe('buildOutline', () => {
  const flag = (id: string) => q(id, 'drapeaux', { countryCode: '', country: id, aliases: [], flagImage: `${id}.png` })
  it('un groupe par jeu (annonce et tableaux compris), un par titre ou scores', () => {
    const rows = withBoards(withIntros([
      title('t'), q('a', 'swap-face'), q('b', 'swap-face'), ...Array.from({ length: 7 }, (_, i) => flag(`f${i}`)),
      scores('s'), q('c', 'duel', { variant: 'visages', lives: 1, seconds: 20, faces: [] }),
    ]))
    const out = buildOutline(rows)
    expect(out.map((g) => g.title)).toEqual(['Bienvenue', 'Swap Face', 'DRAPEAUX DU MONDE', 'Scores', 'Duel de visages'])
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

describe('tableaux du jeu du raciste', () => {
  const heads = (n: number) => Array.from({ length: n }, (_, i) => q(`h${i}`, 'raciste', { name: `Joueur ${i}`, photo: `h${i}.jpg`, country: `Pays ${i}`, note: 'secret' }))
  it('par 3, avec un tableau vide avant chacun ; une série de drapeaux juste après reste à part', () => {
    const rows = withBoards([...heads(4), q('f0', 'drapeaux', { flagImage: 'f0.png', country: 'France' })])
    expect(rows.map((r) => r.id)).toEqual(['board:h0', 'h0', 'h1', 'h2', 'board:h3', 'h3', 'board:f0', 'f0'])
    expect(rows[0]).toMatchObject({ label: 'Le jeu du raciste', intro: { format: 'raciste', board: { number: 1, count: 2, size: 3 } } })
    expect(rows[4].intro?.board).toEqual({ number: 2, count: 2, size: 1 })
    expect(boardPage(rows, rows.findIndex((r) => r.id === 'f0'))).toMatchObject({ slot: 0, size: 1, count: 1 })
  })
  it('cases déjà jouées : tête, nom et pays seulement', () => {
    const rows = withBoards(heads(3))
    expect(boardPage(rows, rows.findIndex((r) => r.id === 'h2'))).toEqual({
      slot: 2, size: 3, number: 1, count: 1,
      done: [{ photo: 'h0.jpg', name: 'Joueur 0', country: 'Pays 0' }, { photo: 'h1.jpg', name: 'Joueur 1', country: 'Pays 1' }],
    })
  })
  it('case déjà jouée : le petit drapeau du pays, s’il est connu', () => {
    const rows = withBoards([q('h0', 'raciste', { name: 'Han Ying', photo: 'h0.jpg', country: 'Allemagne' }), ...heads(2).slice(1)])
    expect(boardPage(rows, rows.findIndex((r) => r.id === 'h1'))?.done).toEqual([
      { photo: 'h0.jpg', name: 'Han Ying', country: 'Allemagne', flag: 'https://flagcdn.com/w160/de.png' },
    ])
  })
})
