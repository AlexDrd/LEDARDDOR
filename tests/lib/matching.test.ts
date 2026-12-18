import { describe, it, expect } from 'vitest'
import { normalizeAnswer, matchesAnswer, sameNumber } from '@/lib/matching'

describe('normalizeAnswer', () => {
  it('retire accents, casse et ponctuation', () =>
    expect(normalizeAnswer('  Adèle   EXARCHOPOULOS !')).toBe('adele exarchopoulos'));
});
describe('matchesAnswer (orthographe exacte)', () => {
  const acc = ['Lionel PUTIN', 'Vladimir MESSI'];
  it('accepte l’une des réponses, majuscules et accents libres', () => {
    expect(matchesAnswer('vladimir messi', acc)).toBe(true)
    expect(matchesAnswer('Adele EXARCHOPOULOS', ['Adèle Exarchopoulos'])).toBe(true)
    expect(matchesAnswer('  lionel-putin ! ', acc)).toBe(true)
  });
  it('refuse toute faute de frappe', () => {
    expect(matchesAnswer('Lionel Putine', acc)).toBe(false)
    expect(matchesAnswer('ionel putin', acc)).toBe(false)
    expect(matchesAnswer('Djibouto', ['Djibouti'])).toBe(false)
    expect(matchesAnswer('Thomas Exarcopoulo', ['Thomas EXARCHOPOULOS'])).toBe(false)
  });
  it('ordre des mots : seulement avec anyOrder', () => {
    expect(matchesAnswer('putin lionel', acc)).toBe(false)
    expect(matchesAnswer('putin lionel', acc, { anyOrder: true })).toBe(true)
    expect(matchesAnswer('putine lionel', acc, { anyOrder: true })).toBe(false)
  });
  it('refuse un seul des deux noms, le vrai nom, une saisie vide', () => {
    expect(matchesAnswer('Lionel', acc, { anyOrder: true })).toBe(false)
    expect(matchesAnswer('Lionel Messi', acc, { anyOrder: true })).toBe(false)
    expect(matchesAnswer('   ', acc)).toBe(false)
  });
  it('accepte une variante listée', () => expect(matchesAnswer('Kirghizistan', ['Kirghizstan', 'Kirghizistan'])).toBe(true));
  it('ligatures : oe pour œ, ae pour æ', () => {
    expect(matchesAnswer('Coeur', ['Cœur'])).toBe(true)
    expect(matchesAnswer('Laetitia MESSI', ['Lætitia MESSI'])).toBe(true)
  });
});
describe('sameNumber', () => {
  it('même nombre, quelle que soit l’écriture', () => {
    expect(sameNumber('3871', '3 871')).toBe(true)
    expect(sameNumber(' 3 871 ', '3871')).toBe(true)
    expect(sameNumber('12,5', '12.5')).toBe(true)
    expect(sameNumber('-4', '−4')).toBe(true)
  })
  it('refuse un autre nombre, le vide et le texte', () => {
    expect(sameNumber('387', '3 871')).toBe(false)
    expect(sameNumber('', '0')).toBe(false)
    expect(sameNumber('abc', '89')).toBe(false)
  })
  it('réponse écrite à la main qui n’est pas un nombre : comparaison habituelle', () => {
    expect(sameNumber('Un Quart', 'un quart')).toBe(true)
  })
})
