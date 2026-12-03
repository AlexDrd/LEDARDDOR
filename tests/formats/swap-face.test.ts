import { describe, it, expect } from 'vitest'
import { deriveSwappedNames, swapFace, type SwapFaceContent } from '@/formats/swap-face/definition'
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
    expect(swapFace.schema.safeParse({ ...sample, swappedNames: ['', 'x'] }).success).toBe(false)
  })
  it('vitesse et vue hôte', () => {
    expect(swapFace.speed).toMatchObject({ openStep: 0, revealStep: 1 })
    expect(swapFace.speed!.acceptedAnswers(sample)).toEqual(sample.swappedNames)
    expect(swapFace.steps).toBe(3)
    expect(swapFace.hostView({ ...sample, note: 'n' })).toEqual({ answer: 'Lionel PUTIN / Vladimir MESSI', notes: 'n' })
  })
  it('le registre retrouve le format', () => expect(getFormat('swap-face').id).toBe('swap-face'))
  it('le registre lève sur id inconnu', () => expect(() => getFormat('nope' as never)).toThrow())
})
