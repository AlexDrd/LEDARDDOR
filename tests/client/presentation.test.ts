import { describe, expect, it } from 'vitest'
import { isSmallScreen, virtualWidth } from '@/client/presentation'

describe('isSmallScreen', () => {
  it('téléphone (en largeur ou en hauteur) : oui', () => {
    expect(isSmallScreen(780, 360)).toBe(true)
    expect(isSmallScreen(360, 780)).toBe(true)
  })
  it('ordinateur ou télé : non', () => {
    expect(isSmallScreen(1920, 1080)).toBe(false)
    expect(isSmallScreen(1280, 720)).toBe(false)
  })
})

describe('virtualWidth (page dessinée en 1080 de haut, réduite pour tenir)', () => {
  it('téléphone allongé à l’horizontale : 1080 de haut, plus large qu’une télé', () => {
    expect(virtualWidth(780, 360)).toBe(2340)
  })
  it('jamais moins large qu’une télé 1920', () => expect(virtualWidth(800, 600)).toBe(1920))
  it('à la verticale : null, la page reste normale (installation, avant la rotation)', () => expect(virtualWidth(360, 780)).toBeNull())
})
