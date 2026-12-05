import { describe, expect, it } from 'vitest'
import { TEAM_COLORS, colorName, defaultTeamColors, textOn } from '@/lib/team-colors'

describe('couleurs d’équipe', () => {
  it('palette sans doublon, au moins 4 couleurs par défaut distinctes', () => {
    const hex = TEAM_COLORS.map((c) => c.hex.toLowerCase())
    expect(new Set(hex).size).toBe(hex.length)
    expect(new Set(defaultTeamColors(4)).size).toBe(4)
  })
  it('texte sombre sur topaze et anis, blanc sur rubis, saphir et ébène', () => {
    expect(textOn('#E0A21B')).toBe('#2B0710')
    expect(textOn('#8DBF2E')).toBe('#2B0710')
    expect(textOn('#C2253B')).toBe('#FFFFFF')
    expect(textOn('#2457C5')).toBe('#FFFFFF')
    expect(textOn('#1B1B1F')).toBe('#FFFFFF')
    expect(textOn('pas une couleur')).toBe('#FFFFFF')
  })
  it('nom de couleur', () => {
    expect(colorName('#c2253b')).toBe('Rubis')
    expect(colorName('#123456')).toBeNull()
  })
})
