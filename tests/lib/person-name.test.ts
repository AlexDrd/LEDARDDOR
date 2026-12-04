import { describe, expect, it } from 'vitest'
import { splitFullName } from '@/lib/person-name'

describe('splitFullName', () => {
  it('sépare prénom et nom', () => {
    expect(splitFullName('Mimie Mathy')).toEqual({ first: 'Mimie', last: 'Mathy' })
  })
  it('réduit les espaces et garde le reste comme nom', () => {
    expect(splitFullName('  Jean-Claude   Van Damme ')).toEqual({ first: 'Jean-Claude', last: 'Van Damme' })
  })
  it('un seul mot', () => {
    expect(splitFullName('Zidane')).toEqual({ first: 'Zidane', last: '' })
  })
  it('chaîne vide', () => {
    expect(splitFullName('')).toEqual({ first: '', last: '' })
  })
})
