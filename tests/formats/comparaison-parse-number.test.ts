import { describe, expect, it } from 'vitest'
import { parseNumber } from '@/formats/comparaison/parse-number'

describe('parseNumber', () => {
  it('accepte virgule et espaces', () => {
    expect(parseNumber('1 234,5')).toBe(1234.5)
    expect(parseNumber('1\u00a0234')).toBe(1234)
    expect(parseNumber('12.5')).toBe(12.5)
    expect(parseNumber('-3,2')).toBe(-3.2)
    expect(parseNumber(' 0 ')).toBe(0)
  })
  it('refuse le texte illisible', () => {
    for (const t of ['', ' ', 'abc', '1,2,3', '12 km', '1e5', '--1', ',']) expect(parseNumber(t)).toBeNull()
  })
})
