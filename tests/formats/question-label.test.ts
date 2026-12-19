import { describe, expect, it } from 'vitest'
import { questionLabel, themeFormat } from '@/formats/registry'

describe('questionLabel', () => {
  it('Drapeaux : libellé du format et pays', () => {
    expect(questionLabel({ format: 'drapeaux', content: { countryCode: 'fr', country: 'France', aliases: [], flagImage: 'a.png' } })).toBe('DRAPEAUX DU MONDE : France')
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

describe('thème réservé à un jeu', () => {
  it('nom du thème = nom du jeu (accents, casse, « s » final ignorés)', () => {
    expect(themeFormat('Juste prix')?.id).toBe('juste-prix')
    expect(themeFormat('  le juste prix ')?.id).toBeUndefined()
    expect(themeFormat('Classements')?.id).toBe('classement')
    expect(themeFormat('rank moi ca')?.id).toBe('classement') // ancien et nouveau nom
    expect(themeFormat('Comparaisons')?.id).toBe('comparaison')
    expect(themeFormat('DRAPEAUX')?.id).toBe('drapeaux')
    expect(themeFormat('Tremendous')).toBeNull()
  })
})
