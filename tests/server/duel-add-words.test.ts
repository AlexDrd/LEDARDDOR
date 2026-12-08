import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryGameStore } from '@/server/memory-store'
import { RecordingBroadcaster } from '@/server/broadcaster'
import { createGame, getHostSnapshot, getPublicSnapshot, hostAction, type Deps } from '@/server/game-service'
import type { QuizItemRow } from '@/server/store'
import type { RefWord } from '@/data/reference/types'

const quizId = crypto.randomUUID()
const itemId = crypto.randomUUID()
const questionId = crypto.randomUUID()
const facesId = crypto.randomUUID()
const START = ['maison', 'jardin', 'rythme', 'abbaye', 'coccyx']
const words: RefWord[] = [
  { word: 'maison', level: 1, def: '' }, { word: 'jardin', level: 1, def: '' }, { word: 'rythme', level: 3, def: '' },
  { word: 'abbaye', level: 3, def: '' }, { word: 'coccyx', level: 5, def: 'Os' },
  ...Array.from({ length: 80 }, (_, i) => ({ word: `difficile${i}`, level: 5 as const, def: `déf ${i}` })),
  ...Array.from({ length: 20 }, (_, i) => ({ word: `facile${i}`, level: 1 as const, def: '' })),
]

function quiz(list: string[]): QuizItemRow[] {
  return [
    { id: itemId, position: 0, kind: 'question', label: null, question: { id: questionId, format: 'duel', points: 4, content: { variant: 'orthographe', lives: 2, words: list } } },
    {
      id: facesId, position: 1, kind: 'question', label: null,
      question: { id: crypto.randomUUID(), format: 'duel', points: 2, content: { variant: 'visages', lives: 1, seconds: 20, faces: [0, 1, 2, 3].map((i) => ({ name: `V${i}`, image: `i${i}.jpg` })) } },
    },
  ]
}

let d: Deps
let store: MemoryGameStore
let code: string

async function setup(list: string[]) {
  store = new MemoryGameStore()
  store.seedQuiz(quizId, quiz(list))
  d = { store, broadcaster: new RecordingBroadcaster(), reference: { words } }
  ;({ code } = await createGame(d, { quizId, teams: [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }] }))
  await hostAction(d, code, { type: 'start' })
  await hostAction(d, code, { type: 'next' }) // étape 1 : duel ouvert
}
beforeEach(() => setup(START))

const content = async () => (await store.getQuizItems(quizId))[0].question!.content as { words: string[]; defs?: string[] }
const hist = async () => (await store.getGameByCode(code))!.state.duels?.[itemId] ?? []
const judge = (ok: boolean, expected: number) => hostAction(d, code, { type: 'duelJudge', ok, expected })
const addWords = async (expected: number) => hostAction(d, code, { type: 'duelAddWords', expected, words: (await content()).words.length })

describe('duel orthographe : ajouter 5 mots en direct', () => {
  it('ajoute 5 mots plus difficiles à la fin, sans toucher aux jugements', async () => {
    await judge(true, 0)
    await judge(true, 1)
    await addWords(2)
    const c = await content()
    expect(c.words).toHaveLength(10)
    expect(c.words.slice(0, 5)).toEqual(START)
    expect(c.words.slice(5).every((w) => w.startsWith('difficile'))).toBe(true)
    expect(c.defs).toHaveLength(10)
    expect(await hist()).toEqual([{ ok: true }, { ok: true }])
  })

  it('liste épuisée sans gagnant : le duel repart', async () => {
    for (let i = 0; i < 5; i++) await judge(true, i)
    expect((await getPublicSnapshot(d, code)).current?.round?.duel?.exhausted).toBe(true)
    await addWords(5)
    expect((await getPublicSnapshot(d, code)).current?.round?.duel?.exhausted).toBe(false)
    const host = (await getHostSnapshot(d, code)).duel
    expect(host?.prompt).toMatch(/^difficile/)
    expect(host?.upcoming).toHaveLength(3) // la télécommande montre les 3 mots suivants
  })

  it('plafond de 60 mots', async () => {
    await setup(Array.from({ length: 58 }, (_, i) => `facile${i % 20}x${i}`))
    await addWords(0)
    expect((await content()).words).toHaveLength(60)
    await expect(addWords(0)).rejects.toThrow('Plus de mots')
  })

  it('double envoi (même nombre de mots vu) : un seul ajout', async () => {
    await hostAction(d, code, { type: 'duelAddWords', expected: 0, words: 5 })
    await hostAction(d, code, { type: 'duelAddWords', expected: 0, words: 5 })
    expect((await content()).words).toHaveLength(10)
  })

  it('expected périmé : rien ne change', async () => {
    await judge(true, 0)
    await addWords(0)
    expect((await content()).words).toEqual(START)
  })

  it('refusé hors duel orthographe', async () => {
    await hostAction(d, code, { type: 'next' })
    await hostAction(d, code, { type: 'next' })
    await hostAction(d, code, { type: 'next' }) // duel visages
    await addWords(0)
    expect((await content()).words).toEqual(START)
  })
})
