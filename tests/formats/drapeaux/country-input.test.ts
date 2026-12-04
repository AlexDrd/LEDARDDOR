import { describe, expect, it } from 'vitest'
import {
  contentAliases, initialCountryState, officialCountry, resolveCountry, type CountryInputState,
} from '@/formats/drapeaux/country-input'

const empty = initialCountryState()
const lines = (s: CountryInputState) => s.aliasText.split('\n').filter(Boolean)

/** Frappe lettre par lettre ; la pause de 500 ms est simulée après chaque lettre (pire cas). */
function typeSlowly(word: string, start: CountryInputState = empty) {
  let state = start
  const imports: string[] = []
  for (let i = 1; i <= word.length; i++) {
    const typed = word.slice(0, i)
    const r = resolveCountry(state, typed, { commit: false })
    expect(r.text).toBe(typed) // le champ n'est jamais réécrit pendant la frappe
    if (r.importCode) imports.push(r.importCode)
    state = r.state
  }
  return { state, imports }
}

describe('resolveCountry', () => {
  it('« Ukraine » lettre par lettre : jamais réécrit, état final ua sans trace de gb', () => {
    const { state, imports } = typeSlowly('Ukraine')
    expect(imports.at(-1)).toBe('ua')
    const final = resolveCountry(state, 'Ukraine', { commit: true })
    expect(final.text).toBe('Ukraine')
    expect(final.state.countryCode).toBe('ua')
    expect(final.importCode).toBeNull() // déjà appliqué
    expect(lines(final.state)).not.toContain('UK')
    expect(lines(final.state)).not.toContain('Grande-Bretagne')
  })

  it('« Ukraine » tapé vite puis validé : un seul import, ua', () => {
    const r = resolveCountry(empty, 'Ukraine', { commit: true })
    expect(r.state.countryCode).toBe('ua')
    expect(r.importCode).toBe('ua')
  })

  it('« USA » → us ; le champ garde « USA » pendant la frappe, prend « États-Unis » à la validation', () => {
    const typing = resolveCountry(empty, 'USA', { commit: false })
    expect(typing.text).toBe('USA')
    expect(typing.state.countryCode).toBe('us')
    expect(typing.importCode).toBe('us')
    expect(lines(typing.state)).toContain('États-Unis') // nom officiel ajouté : le texte tapé diffère
    const blur = resolveCountry(typing.state, 'USA', { commit: true })
    expect(blur.text).toBe('États-Unis')
    expect(blur.importCode).toBeNull()
  })

  it('« Burkina Faso » → bf, nom officiel « Burkina Faso » (pas de « Faso Faso »)', () => {
    const { state } = typeSlowly('Burkina Faso')
    expect(state.countryCode).toBe('bf')
    const r = resolveCountry(state, 'Burkina Faso', { commit: true })
    expect(r.text).toBe('Burkina Faso')
    expect(officialCountry('Burkina Faso')).toBe('Burkina Faso')
    expect(lines(r.state)).toEqual(['Burkina'])
  })

  it('« Nigeria » → ng (Niger reconnu au passage, puis remplacé)', () => {
    const { state, imports } = typeSlowly('Nigeria')
    expect(state.countryCode).toBe('ng')
    expect(imports.at(-1)).toBe('ng')
    expect(lines(state)).toEqual(['Nigéria'])
  })

  it('reconnu puis non reconnu : code vidé, variantes auto retirées, variantes manuelles gardées', () => {
    const fr = resolveCountry(empty, 'France', { commit: true }).state
    const withManual = { ...fr, aliasText: `${fr.aliasText}\nL'Hexagone`.trim(), flagImage: 'media/fr.png', flagAuto: true }
    const r = resolveCountry(withManual, 'Francie', { commit: false })
    expect(r.text).toBe('Francie')
    expect(r.state.countryCode).toBe('')
    expect(r.cancelImport).toBe(true)
    expect(lines(r.state)).toEqual(["L'Hexagone"])
    expect(r.state.flagImage).toBe('') // drapeau importé automatiquement retiré
  })

  it('non reconnu : un drapeau personnalisé est gardé', () => {
    const us = resolveCountry(empty, 'USA', { commit: false }).state
    const custom = { ...us, flagImage: 'media/perso.png', flagAuto: false }
    expect(resolveCountry(custom, 'Angleterre', { commit: false }).state.flagImage).toBe('media/perso.png')
  })

  it('changement de pays : remplace les variantes auto, garde les manuelles, retire le drapeau auto', () => {
    const fr = resolveCountry(empty, 'Pays-Bas', { commit: true }).state
    const s = { ...fr, aliasText: `${fr.aliasText}\nOranje`, flagImage: 'media/nl.png', flagAuto: true }
    const r = resolveCountry(s, 'Belgique', { commit: true })
    expect(r.state.countryCode).toBe('be')
    expect(r.importCode).toBe('be')
    expect(lines(r.state)).toEqual(['Oranje'])
    expect(r.state.flagImage).toBe('')
  })

  it('variante auto modifiée à la main : devient manuelle, gardée', () => {
    const us = resolveCountry(empty, 'États-Unis', { commit: true }).state
    expect(lines(us)).toContain('USA')
    const edited = { ...us, aliasText: us.aliasText.replace('USA', 'U.S.A.') }
    expect(lines(resolveCountry(edited, 'Mars', { commit: false }).state)).toEqual(['U.S.A.'])
  })

  it('texte vide ou inconnu sans pays appliqué : rien ne change', () => {
    const r = resolveCountry(empty, 'Atlantide', { commit: true })
    expect(r.state).toBe(empty)
    expect(r.text).toBe('Atlantide')
    expect(r.importCode).toBeNull()
    expect(r.cancelImport).toBe(false)
  })
})

describe('initialCountryState', () => {
  it('question existante : variantes du pays considérées comme auto, les autres manuelles', () => {
    const s = initialCountryState({ countryCode: 'us', aliases: ['USA', 'Amérique du Nord'], flagImage: 'media/us.png' })
    expect(s.autoAliases).toEqual(['USA'])
    expect(s.flagAuto).toBe(true)
    expect(lines(resolveCountry(s, 'Mars', { commit: false }).state)).toEqual(['Amérique du Nord'])
  })
  it('drapeau personnalisé (code vide) : drapeau non auto', () => {
    expect(initialCountryState({ countryCode: '', aliases: [], flagImage: 'media/en.png' }).flagAuto).toBe(false)
  })
})

describe('enregistrement', () => {
  it('officialCountry : nom officiel si reconnu, texte tapé sinon', () => {
    expect(officialCountry(' usa ')).toBe('États-Unis')
    expect(officialCountry('  Angleterre ')).toBe('Angleterre')
  })
  it('contentAliases : lignes nettoyées, sans doublon ni le nom du pays', () => {
    expect(contentAliases('USA\n\n États-Unis \nusa\nUS', 'États-Unis')).toEqual(['USA', 'US'])
  })
})
