import { describe, it, expect } from 'vitest'
import { COUNTRIES, findCountry, suggestCountries, flagSourceUrl } from '@/lib/countries'
import { normalizeAnswer } from '@/lib/matching'

describe('COUNTRIES', () => {
  it('contient au moins 197 pays', () => {
    expect(COUNTRIES.length).toBeGreaterThanOrEqual(197)
  })

  it('a des codes uniques de deux lettres minuscules', () => {
    const codes = COUNTRIES.map((c) => c.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const code of codes) expect(code).toMatch(/^[a-z]{2}$/)
  })

  it('n\'a aucun doublon de nom normalisé, entre noms ni entre alias', () => {
    const seen = new Map<string, string>()
    const dups: string[] = []
    for (const c of COUNTRIES) {
      const own = new Set<string>()
      for (const label of [c.name, ...c.aliases]) {
        const n = normalizeAnswer(label)
        if (own.has(n)) continue
        own.add(n)
        const prev = seen.get(n)
        if (prev !== undefined) dups.push(`${n} (${prev} / ${c.code})`)
        else seen.set(n, c.code)
      }
    }
    expect(dups).toEqual([])
  })
})

describe('findCountry', () => {
  const cases: [string, string | null][] = [
    ['France', 'fr'],
    ['  france ', 'fr'],
    ['Etats Unis', 'us'],
    ['USA', 'us'],
    ['Hollande', 'nl'],
    ['Pays-Bas', 'nl'],
    ['Kirghizstan', 'kg'],
    ['Kirghizistan', 'kg'],
    ['cote d ivoire', 'ci'],
    ['Birmanie', 'mm'],
    ['Myanmar', 'mm'],
    ['Biélorussie', 'by'],
    ['Bélarus', 'by'],
    ['RDC', 'cd'],
    ['République démocratique du Congo', 'cd'],
    ['Congo', 'cg'],
    ['Royaume Uni', 'gb'],
    ['Tchéquie', 'cz'],
    ['République tchèque', 'cz'],
    ['Eswatini', 'sz'],
    ['Swaziland', 'sz'],
    ['Macédoine du Nord', 'mk'],
    ['Angleterre', null], // l'Angleterre a son propre drapeau
    ['Atlantide', null],
  ]
  it.each(cases)('%s -> %s', (input, code) => {
    expect(findCountry(input)?.code ?? null).toBe(code)
  })
})

describe('suggestCountries', () => {
  it('trouve l\'Allemagne pour « alle »', () => {
    expect(suggestCountries('alle').map((c) => c.code)).toContain('de')
  })
  it('donne [] pour un préfixe vide', () => {
    expect(suggestCountries('')).toEqual([])
    expect(suggestCountries('  ')).toEqual([])
  })
  it('limite à 8 par défaut', () => {
    expect(suggestCountries('a').length).toBeLessThanOrEqual(8)
    expect(suggestCountries('a', 3).length).toBeLessThanOrEqual(3)
  })
})

describe('flagSourceUrl', () => {
  it('construit l\'URL flagcdn', () => {
    expect(flagSourceUrl('fr')).toBe('https://flagcdn.com/w1280/fr.png')
  })
})
