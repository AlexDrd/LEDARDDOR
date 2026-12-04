import { describe, expect, it } from 'vitest'
import { questionLabel } from '@/formats/registry'

describe('questionLabel', () => {
  it('Drapeaux : libellé du format et pays', () => {
    expect(questionLabel({ format: 'drapeaux', content: { countryCode: 'fr', country: 'France', aliases: [], flagImage: 'a.png' } })).toBe('Drapeaux : France')
  })
  it('Swap Face : libellé du format et noms échangés', () => {
    expect(questionLabel({ format: 'swap-face', content: { swappedNames: ['Lionel Putin', 'Vladimir Messi'] } })).toBe('Swap Face : Lionel Putin / Vladimir Messi')
  })
  it('format inconnu → « Question »', () => {
    expect(questionLabel({ format: 'inconnu', content: {} })).toBe('Question')
  })
  it('contenu illisible → « Question »', () => {
    expect(questionLabel({ format: 'drapeaux', content: null })).toBe('Question')
    expect(questionLabel({ format: 'swap-face', content: {} })).toBe('Question')
  })
})
