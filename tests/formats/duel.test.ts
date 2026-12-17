import { describe, expect, it } from 'vitest'
import { duel, type DuelContent } from '@/formats/duel/definition'
import { resolveSteps } from '@/formats/registry'

const face = (i: number) => ({ name: `NOM-SECRET-${i}`, image: `img${i}.jpg` })
const faces = (n = 6): DuelContent => ({ variant: 'visages', lives: 2, faces: Array.from({ length: n }, (_, i) => face(i)), seconds: 30, note: 'NOTE' })
const ortho: DuelContent = { variant: 'orthographe', lives: 3, words: ['MOT-SECRET', 'autre'], note: 'NOTE-X' }
const calcul: DuelContent = { variant: 'calcul', lives: 3, calcs: [{ q: '7 × 8', a: '56' }, { q: '1 + 1', a: '2' }] }
const ok = (c: unknown) => duel.schema.safeParse(c).success

describe('schéma', () => {
  it('accepte les trois variantes', () => {
    expect(ok(ortho)).toBe(true)
    expect(ok(calcul)).toBe(true)
    expect(ok(faces())).toBe(true)
  })
  it('refuse lives 0 ou 6', () => {
    for (const lives of [0, 6]) expect(ok({ ...ortho, lives })).toBe(false)
  })
  it('refuse 0 ou 61 mots, un mot vide ou trop long', () => {
    expect(ok({ ...ortho, words: [] })).toBe(false)
    expect(ok({ ...ortho, words: Array.from({ length: 61 }, () => 'a') })).toBe(false)
    expect(ok({ ...ortho, words: ['  '] })).toBe(false)
    expect(ok({ ...ortho, words: ['a'.repeat(61)] })).toBe(false)
  })
  it('calcul mental : toujours un BO7, la première équipe à 4 bonnes réponses gagne (quel que soit l’ancien réglage)', () => {
    expect(duel.duel!.lives(calcul)).toBe(4)
    expect(duel.publicView(calcul, 0)).toMatchObject({ lives: 4 })
  })
  it('refuse un calcul vide', () => {
    expect(ok({ ...calcul, calcs: [{ q: '', a: '2' }] })).toBe(false)
  })
  it('refuse 3 ou 31 visages, seconds 9 ou 121', () => {
    expect(ok(faces(3))).toBe(false)
    expect(ok(faces(31))).toBe(false)
    expect(ok(faces(4))).toBe(true)
    expect(ok(faces(30))).toBe(true)
    expect(ok({ ...faces(), seconds: 9 })).toBe(false)
    expect(ok({ ...faces(), seconds: 121 })).toBe(false)
  })
})

describe('étapes et config', () => {
  it('3 étapes (liste) ou 4 (visages)', () => {
    expect(resolveSteps(duel as never, ortho)).toBe(3)
    expect(resolveSteps(duel as never, faces())).toBe(4)
    expect([duel.duel!.playStep(ortho), duel.duel!.resultStep(ortho)]).toEqual([1, 2])
    expect([duel.duel!.playStep(faces()), duel.duel!.resultStep(faces())]).toEqual([2, 3])
  })
  it('reveal et prompt', () => {
    expect(duel.duel!.reveal(calcul, 0)).toEqual({ text: '7 × 8 = 56' })
    expect(duel.duel!.prompt(calcul, 0)).toBe('7 × 8 → 56')
    expect(duel.duel!.reveal(faces(), 1)).toEqual({ text: 'NOM-SECRET-1', image: 'img1.jpg' })
    expect(duel.duel!.prompt(ortho, 0)).toBe('MOT-SECRET')
  })
})

describe('publicView', () => {
  it('liste : jamais de mot ni de calcul, à aucune étape', () => {
    for (const c of [ortho, calcul]) for (let step = 0; step < 3; step++) {
      const json = JSON.stringify(duel.publicView(c, step))
      expect(json).not.toMatch(/SECRET|autre|7 ×|56|NOTE/)
      expect(duel.publicView(c, step)).toEqual({ variant: c.variant, lives: c.variant === 'calcul' ? 4 : 3, count: 2 })
    }
  })
  it('visages : images sans noms à l’étape 1, rien à l’étape 2, noms à l’étape 3', () => {
    const c = faces()
    expect(duel.publicView(c, 0)).toEqual({ variant: 'visages', lives: 1, count: 6, seconds: 30 })
    const v1 = duel.publicView(c, 1)
    expect((v1.faces as unknown[])).toHaveLength(6)
    expect(JSON.stringify(v1)).not.toContain('SECRET')
    expect(duel.publicView(c, 2).faces).toBeUndefined()
    expect(JSON.stringify(duel.publicView(c, 2))).not.toContain('SECRET')
    expect((duel.publicView(c, 3).faces as { name: string }[])[2].name).toBe('NOM-SECRET-2')
    expect(JSON.stringify(duel.publicView(c, 3))).not.toContain('NOTE')
  })
})

describe('hostView et résumé', () => {
  it('liste complète et note', () => {
    expect(duel.hostView(ortho)).toEqual({ answer: 'MOT-SECRET\nautre', notes: 'NOTE-X' })
    expect(duel.hostView(calcul).answer).toBe('7 × 8 = 56\n1 + 1 = 2')
  })
  it('résumés', () => {
    expect(duel.summary(ortho)).toBe('Orthographe (2 mots)')
    expect(duel.summary(calcul)).toBe('Calcul (2 calculs)')
    expect(duel.summary(faces(20))).toBe('Visages (20)')
  })
})

describe('Duel visages : une seule vie, liste alphabétique', () => {
  const visages: DuelContent = { variant: 'visages', lives: 3, seconds: 20, faces: ['Zoé', 'anne', 'Éric', 'Bob'].map((name) => ({ name, image: `${name}.jpg` })) }
  it('une seule vie, quelle que soit la saisie : la première erreur élimine', () => {
    expect(duel.duel!.lives(visages)).toBe(1)
    expect(duel.publicView(visages, 0).lives).toBe(1)
  })
  it('l’animateur voit les noms dans l’ordre alphabétique', () => {
    expect(duel.hostView(visages, 0).answer).toBe(['anne', 'Bob', 'Éric', 'Zoé'].join(String.fromCharCode(10)))
  })
})


describe('Orthographe : définitions pour l’animateur', () => {
  const c: DuelContent = { variant: 'orthographe', lives: 2, words: ['cirrhose', 'cabane'], defs: ['maladie du foie', ''] }
  it('schéma : définitions facultatives', () => {
    expect(duel.schema.safeParse(c).success).toBe(true)
    expect(duel.schema.safeParse({ ...c, defs: undefined }).success).toBe(true)
  })
  it('hint : la définition du mot, sinon rien', () => {
    expect(duel.duel!.hint!(c, 0)).toBe('maladie du foie')
    expect(duel.duel!.hint!(c, 1)).toBeUndefined()
    expect(duel.duel!.hint!({ ...c, defs: undefined }, 0)).toBeUndefined()
  })
  it('jamais dans la vue publique', () => {
    for (const step of [0, 1, 2]) expect(JSON.stringify(duel.publicView(c, step))).not.toContain('foie')
  })
})
