import { describe, expect, it } from 'vitest'
import { previewGame } from '@/server/preview'

const swap = {
  personA: { first: 'Lionel', last: 'Messi' },
  personB: { first: 'Vladimir', last: 'Putin' },
  swappedNames: ['Lionel PUTIN', 'Vladimir MESSI'],
  swapImages: ['media/x/swap.jpg'],
  originalImages: ['media/x/a.jpg', 'media/x/b.jpg'],
}
const cmpItem = (name: string, value: number) => ({ name, image: `${name}.jpg`, value, source: 'https://example.com/x' })
const comparaison = {
  prompt: 'Le plus grand ?', direction: 'max', unit: 'm', seconds: 30,
  pairs: [{ a: cmpItem('x', 10), b: cmpItem('y', 5) }, { a: cmpItem('z', 1), b: cmpItem('w', 2) }],
}
const justePrix = { seconds: 60, items: [{ id: 'aaaaaa', name: 'A', image: 'a.jpg', price: 100 }, { id: 'bbbbbb', name: 'B', image: 'b.jpg', price: 500 }] }
const visages = { variant: 'visages', lives: 1, seconds: 20, faces: [0, 1, 2, 3].map((i) => ({ name: `VISAGE${i}`, image: `i${i}.jpg` })) }

describe('aperçu télé (rejeu sans base)', () => {
  it('commence sur l’écran d’annonce du jeu, puis avance et recule dans les étapes', async () => {
    const p0 = await previewGame({ format: 'swap-face', content: swap, actions: [] })
    expect(p0.snapshot.phase).toBe('playing')
    expect(p0.snapshot.current?.kind).toBe('intro')
    expect(p0.position).toBe(1)
    expect(p0.total).toBe(2)
    const p1 = await previewGame({ format: 'swap-face', content: swap, actions: [{ type: 'next' }] })
    expect(p1.snapshot.current?.kind).toBe('question')
    expect(p1.snapshot.current?.step).toBe(0)
    expect(p1.host?.answer).toContain('PUTIN')
    const back = await previewGame({ format: 'swap-face', content: swap, actions: [{ type: 'next' }, { type: 'next' }, { type: 'prev' }] })
    expect(back.snapshot.current?.step).toBe(0)
  })

  it('jeu de rapidité : une équipe trouve, la manche se ferme et ses points s’affichent', async () => {
    const p = await previewGame({ format: 'swap-face', content: swap, points: 2, actions: [{ type: 'next' }, { type: 'win', team: 1 }] })
    const round = p.snapshot.current?.round
    expect(round?.status).toBe('closed')
    expect(round?.winner?.teamId).toBe(p.snapshot.teams[1].id)
    expect(p.snapshot.teams[1].score).toBe(2)
    expect(p.can.win).toBe(false)
  })

  it('propose les bonnes simulations selon le type de manche', async () => {
    const speed = await previewGame({ format: 'swap-face', content: swap, actions: [{ type: 'next' }] })
    expect(speed.can).toMatchObject({ win: true, teamAnswers: false, guess: false })
    const team = await previewGame({ format: 'comparaison', content: comparaison, actions: [{ type: 'next' }, { type: 'next' }] })
    expect(team.can).toMatchObject({ win: false, teamAnswers: true })
    const voted = await previewGame({ format: 'comparaison', content: comparaison, actions: [{ type: 'next' }, { type: 'next' }, { type: 'teamAnswers' }] })
    expect(voted.snapshot.current?.round?.team?.answered).toHaveLength(2)
    const turns = await previewGame({ format: 'juste-prix', content: justePrix, actions: [{ type: 'next' }, { type: 'next' }, { type: 'guess' }] })
    expect(turns.snapshot.current?.round?.turn?.history).toHaveLength(1)
    expect(turns.can.guess).toBe(true)
  })

  it('le rejeu est stable : mêmes actions, mêmes réponses simulées', async () => {
    const actions = [{ type: 'next' }, { type: 'next' }, { type: 'teamAnswers' }, { type: 'next' }] as const
    const a = await previewGame({ format: 'comparaison', content: comparaison, actions: [...actions] })
    const b = await previewGame({ format: 'comparaison', content: comparaison, actions: [...actions] })
    const answers = (p: typeof a) => p.snapshot.current?.round?.team?.results?.map((r) => r.answer)
    expect(answers(a)).toHaveLength(2)
    expect(answers(a)).toEqual(answers(b))
  })

  it('duel visages : les jugements de l’animateur s’affichent', async () => {
    const play = [{ type: 'next' }, { type: 'next' }, { type: 'next' }] as const // annonce → mémorisation → jeu
    const base = await previewGame({ format: 'duel', content: visages, actions: [...play] })
    expect(base.duel?.kind).toBe('faces')
    expect(base.can.duel).toBe(true)
    const judged = await previewGame({ format: 'duel', content: visages, actions: [...play, { type: 'duel', ok: true, face: 2 }] })
    expect(judged.snapshot.current?.round?.duel?.cited[0].index).toBe(2)
  })

  it('duel orthographe : à l’étape de jeu, on juge « bien écrit » ou « raté »', async () => {
    const words = { variant: 'orthographe', lives: 2, words: ['jouet', 'ballon', 'jardin', 'singe', 'camion'] }
    const before = await previewGame({ format: 'duel', content: words, actions: [{ type: 'next' }] })
    expect(before.can.duel).toBe(false) // étape 1 : le duel n'a pas commencé
    const play = [{ type: 'next' }, { type: 'next' }] as const
    const open = await previewGame({ format: 'duel', content: words, actions: [...play] })
    expect(open.can.duel).toBe(true)
    expect(open.duel?.prompt).toBeTruthy()
    const judged = await previewGame({ format: 'duel', content: words, actions: [...play, { type: 'duel', ok: true }, { type: 'duel', ok: false }] })
    expect(judged.snapshot.current?.round?.duel?.log?.map((e) => e.ok)).toEqual([true, false])
    expect(judged.ignored).toBe(0)
  })

  it('calcul mental (BO) : égalité une fois les calculs épuisés, calcul décisif, puis gagnant', async () => {
    const calc = { variant: 'calcul', lives: 2, calcs: [{ q: '9 × 9', a: '81' }, { q: '6 × 7', a: '42' }] }
    const tie = [{ type: 'next' }, { type: 'next' }, { type: 'duel', ok: true, team: 0 }, { type: 'duel', ok: true, team: 1 }] as const
    const p = await previewGame({ format: 'duel', content: calc, actions: [...tie] })
    expect(p.snapshot.current?.round?.duel?.exhausted).toBe(true)
    expect(p.snapshot.current?.round?.duel?.teams.map((t) => t.found)).toEqual([1, 1])
    const won = await previewGame({ format: 'duel', content: calc, actions: [...tie, { type: 'duelAdd' }, { type: 'duel', ok: true, team: 1 }] })
    expect(won.snapshot.current?.round?.duel?.winnerTeamId).toBe(won.snapshot.teams[1].id)
    expect(won.ignored).toBe(0)
  })

  it('refuse un contenu invalide avec les erreurs du formulaire', async () => {
    await expect(previewGame({ format: 'swap-face', content: { personA: {} }, actions: [] })).rejects.toThrow(/personA/)
  })

  it('ignore une action impossible au lieu d’échouer', async () => {
    const p = await previewGame({ format: 'swap-face', content: swap, actions: [{ type: 'guess' }, { type: 'teamAnswers' }, { type: 'next' }] })
    expect(p.snapshot.current?.kind).toBe('question')
    expect(p.ignored).toBe(2)
  })
})
