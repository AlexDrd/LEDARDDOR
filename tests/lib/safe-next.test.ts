import { describe, expect, it } from 'vitest'
import { safeNext } from '@/lib/safe-next'

describe('safeNext', () => {
  it('garde un chemin interne', () => {
    expect(safeNext('/animer/ABCD')).toBe('/animer/ABCD')
    expect(safeNext('/ecran')).toBe('/ecran')
    expect(safeNext('/atelier/quiz/1?x=2')).toBe('/atelier/quiz/1?x=2')
  })
  it('refuse les redirections externes ou bizarres', () => {
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'animer', '', '/x\nSet-Cookie', ' /animer']) {
      expect(safeNext(bad)).toBe('/animer')
    }
  })
  it('refuse les valeurs absentes ou trop longues', () => {
    expect(safeNext(undefined)).toBe('/animer')
    expect(safeNext(null)).toBe('/animer')
    expect(safeNext('/' + 'a'.repeat(300))).toBe('/animer')
  })
  it('ne renvoie jamais vers la connexion ou le rappel', () => {
    expect(safeNext('/connexion')).toBe('/animer')
    expect(safeNext('/auth/callback?code=1')).toBe('/animer')
  })
})
