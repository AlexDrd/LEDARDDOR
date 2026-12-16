import { describe, it, expect } from 'vitest'
import { deriveSwappedNames, frozenNames, swapAnswers, swapFace, type SwapFaceContent } from '@/formats/swap-face/definition'
import { matchesAnswer } from '@/lib/matching'
import { getFormat } from '@/formats/registry'

const sample: SwapFaceContent = {
  personA: { first: 'Lionel', last: 'Messi' },
  personB: { first: 'Vladimir', last: 'Putin' },
  swappedNames: ['Lionel PUTIN', 'Vladimir MESSI'],
  swapImages: ['media/x/swap.jpg'],
  originalImages: ['media/x/a.jpg', 'media/x/b.jpg'],
}

describe('swap-face', () => {
  it('inverse prénoms et noms', () =>
    expect(deriveSwappedNames({ first: 'Lionel', last: 'Messi' }, { first: 'Vladimir', last: 'Putin' }))
      .toEqual(['Lionel PUTIN', 'Vladimir MESSI']))
  it('étape 0 ne fuit rien', () => {
    const v = JSON.stringify(swapFace.publicView(sample, 0))
    for (const secret of ['PUTIN', 'MESSI', 'Messi', 'Putin', sample.originalImages[0], sample.originalImages[1]])
      expect(v).not.toContain(secret)
  })
  it('étape 1 révèle les noms inversés seulement', () => {
    const v = swapFace.publicView(sample, 1)
    expect(v.swappedNames).toEqual(['Lionel PUTIN', 'Vladimir MESSI'])
    expect(v.originalImages).toBeUndefined()
    expect(v.realNames).toBeUndefined()
  })
  it('étape 2 révèle les originaux', () => {
    const v = swapFace.publicView(sample, 2)
    expect(v.originalImages).toEqual(sample.originalImages)
    expect(v.realNames).toEqual(['Lionel Messi', 'Vladimir Putin'])
  })
  it('le schéma refuse 0 ou 3 images échangées', () => {
    expect(swapFace.schema.safeParse({ ...sample, swapImages: [] }).success).toBe(false)
    expect(swapFace.schema.safeParse({ ...sample, swapImages: ['a', 'b', 'c'] }).success).toBe(false)
  })
  it('le schéma refuse des noms vides et accepte le sample', () => {
    expect(swapFace.schema.safeParse(sample).success).toBe(true)
    expect(swapFace.schema.safeParse({ ...sample, personA: { first: '', last: 'Messi' } }).success).toBe(false)
    expect(swapFace.schema.safeParse({ ...sample, personA: { first: ' ', last: '' } }).success).toBe(false)
    expect(swapFace.schema.safeParse({ ...sample, swappedNames: ['', 'x'] }).success).toBe(false)
  })
  it('vitesse et vue hôte', () => {
    expect(swapFace.speed).toMatchObject({ openStep: 0, revealStep: 1 })
    expect(swapFace.speed!.acceptedAnswers(sample)).toEqual(sample.swappedNames)
    expect(swapFace.steps).toBe(3)
    expect(swapFace.hostView({ ...sample, note: 'n' })).toEqual({ answer: 'Lionel PUTIN / Vladimir MESSI', notes: 'n' })
  })
  describe('autres façons d’écrire une personne (Maïté)', () => {
    const maite: SwapFaceContent = {
      ...sample,
      personA: { first: 'Maïté', last: 'Ordonez', aliases: ['Marie-Thérèse Ordonez', 'La Maïté'] },
      personB: { first: 'Jean', last: 'Dujardin' },
      swappedNames: ['Maïté DUJARDIN', 'Jean ORDONEZ'],
    }
    it('toutes les combinaisons : variante complète = prénom et nom, un seul mot = prénom ou nom', () => {
      const ok = (t: string) => matchesAnswer(t, swapFace.speed!.acceptedAnswers(maite), { anyOrder: swapFace.speed!.anyOrder })
      expect(ok('Maïté Dujardin')).toBe(true)
      expect(ok('Marie-Thérèse Dujardin')).toBe(true)
      expect(ok('marie therese dujardin')).toBe(true)
      expect(ok('Jean Ordonez')).toBe(true)
      expect(ok('La Maïté Dujardin')).toBe(true)
      expect(ok('Jean Dujardin')).toBe(false)
    })
    it('un seul mot (Maïté) vaut aussi comme nom', () => {
      const solo: SwapFaceContent = { ...maite, personA: { first: 'Maïté', last: 'Ordonez', aliases: ['Maïté'] } }
      expect(swapAnswers(solo)).toContain('Jean MAÏTÉ')
    })
    it('sans variante : les noms inversés, et un nom inversé corrigé à la main reste accepté', () => {
      expect(swapAnswers(sample)).toEqual(sample.swappedNames)
      expect(swapAnswers({ ...maite, swappedNames: ['Maïté DUJARDIN-X', 'Jean ORDONEZ'] })).toContain('Maïté DUJARDIN-X')
    })
    it('pas de doublon ; le schéma accepte les variantes et refuse une variante vide', () => {
      const all = swapAnswers(maite)
      expect(new Set(all).size).toBe(all.length)
      expect(swapFace.schema.safeParse(maite).success).toBe(true)
      expect(swapFace.schema.safeParse({ ...maite, personA: { first: 'Maïté', last: 'Ordonez', aliases: [' '] } }).success).toBe(false)
    })
    it('l’animateur voit les autres réponses acceptées ; l’écran garde le nom principal', () => {
      const h = swapFace.hostView({ ...maite, note: 'n' })
      expect(h.answer).toBe('Maïté DUJARDIN / Jean ORDONEZ')
      expect(h.notes).toContain('Aussi accepté : Marie-Thérèse DUJARDIN')
      expect(h.notes).toContain('n')
      expect(swapFace.publicView(maite, 2).realNames).toEqual(['Maïté Ordonez', 'Jean Dujardin'])
      expect(JSON.stringify(swapFace.publicView(maite, 1))).not.toContain('Marie-Thérèse')
    })
  })
  describe('personne d’un seul nom (Maïté, Madonna)', () => {
    it('le nom est facultatif : le seul nom sert de prénom et de nom dans l’échange', () => {
      expect(deriveSwappedNames({ first: 'Maïté', last: '' }, { first: 'Jean', last: 'Dujardin' })).toEqual(['Maïté DUJARDIN', 'Jean MAÏTÉ'])
      const solo: SwapFaceContent = { ...sample, personA: { first: 'Maïté', last: '' }, personB: { first: 'Jean', last: 'Dujardin' }, swappedNames: ['Maïté DUJARDIN', 'Jean MAÏTÉ'] }
      expect(swapFace.schema.safeParse(solo).success).toBe(true)
      expect(swapFace.publicView(solo, 2).realNames).toEqual(['Maïté', 'Jean Dujardin'])
      expect(swapAnswers(solo)).toEqual(['Maïté DUJARDIN', 'Jean MAÏTÉ'])
    })
  })
  it('question rouverte : un nom inversé n’est figé que s’il a été corrigé à la main', () => {
    expect(frozenNames(sample)).toEqual([null, null])
    expect(frozenNames({ ...sample, swappedNames: ['Lionel P.', 'Vladimir MESSI'] })).toEqual(['Lionel P.', null])
    // Noms enregistrés avec l'ancien calcul (Maïté sans nom) : recalculés, plus figés.
    const solo = { ...sample, personA: { first: 'Olivier', last: 'Giroud' }, personB: { first: 'Maïté', last: '' }, swappedNames: ['Olivier ', 'Maïté GIROUD'] as [string, string] }
    expect(frozenNames(solo)).toEqual([null, null])
  })
  it('le registre retrouve le format', () => expect(getFormat('swap-face').id).toBe('swap-face'))
  it('le registre lève sur id inconnu', () => expect(() => getFormat('nope' as never)).toThrow())
})
