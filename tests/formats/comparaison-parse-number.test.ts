import { describe, expect, it } from 'vitest'
import { formatDisplayNumber, formatNumber, parseNumber } from '@/formats/comparaison/parse-number'

describe('parseNumber', () => {
  it('accepte virgule et espaces', () => {
    expect(parseNumber('1 234,5')).toBe(1234.5)
    expect(parseNumber('1\u00a0234')).toBe(1234)
    expect(parseNumber('1\u202f234')).toBe(1234)
    expect(parseNumber('12.5')).toBe(12.5)
    expect(parseNumber('5.')).toBe(5)
    expect(parseNumber('-3,2')).toBe(-3.2)
    expect(parseNumber(' 0 ')).toBe(0)
  })
  it('accepte le signe moins typographique U+2212', () => {
    expect(parseNumber('−3,2')).toBe(-3.2)
    expect(parseNumber('−1 234')).toBe(-1234)
    expect(parseNumber('−−1')).toBeNull()
    expect(parseNumber('−')).toBeNull()
  })
  it('refuse le texte illisible', () => {
    for (const t of ['', ' ', 'abc', '1,2,3', '12 km', '1e5', '--1', ',', '-']) expect(parseNumber(t)).toBeNull()
  })
  it('aller-retour formatNumber puis parseNumber', () => {
    for (const n of [1e21, 1e-7, 0, -3.2, 1234.5]) {
      const t = formatNumber(n)
      expect(t).not.toMatch(/e/i)
      expect(parseNumber(t)).toBe(n)
    }
    expect(formatNumber(1234.5)).toBe('1234,5')
  })
})

describe('formatDisplayNumber', () => {
  // fr-FR sépare les milliers par une espace fine insécable (U+202F) ; on accepte aussi U+00A0 selon la version d'ICU.
  const SEP = '[\u202f\u00a0]'
  it('écrit les nombres à la française', () => {
    expect(formatDisplayNumber(1411750000)).toMatch(new RegExp(`^1${SEP}411${SEP}750${SEP}000$`))
    expect(formatDisplayNumber(1234.5)).toBe('1234,5')
    expect(formatDisplayNumber(12345.5)).toMatch(new RegExp(`^12${SEP}345,5$`))
    expect(formatDisplayNumber(330)).toBe('330')
    expect(formatDisplayNumber(0.5)).toBe('0,5')
    expect(formatDisplayNumber(-3.2)).toMatch(/^[-\u2212]3,2$/)
  })
  it('pas de s\u00e9parateur de milliers sous 10 000 (ann\u00e9es)', () => {
    expect(formatDisplayNumber(1950)).toBe('1950')
    expect(formatDisplayNumber(9999)).toBe('9999')
    expect(formatDisplayNumber(-1950)).toMatch(/^[-\u2212]1950$/)
    expect(formatDisplayNumber(10000)).toMatch(new RegExp(`^10${SEP}000$`))
    expect(formatDisplayNumber(-12000)).toMatch(new RegExp(`^[-\u2212]12${SEP}000$`))
  })
})
