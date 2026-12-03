import { describe, it, expect } from 'vitest'
import { normalizeAnswer, matchesAnswer } from '@/lib/matching'

describe('normalizeAnswer', () => {
  it('retire accents, casse et ponctuation', () =>
    expect(normalizeAnswer('  Adèle   EXARCHOPOULOS !')).toBe('adele exarchopoulos'));
});
describe('matchesAnswer', () => {
  const acc = ['Lionel PUTIN', 'Vladimir MESSI'];
  it('accepte l’un des deux noms inversés', () => expect(matchesAnswer('vladimir messi', acc)).toBe(true));
  it('accepte l’ordre inversé des mots', () => expect(matchesAnswer('putin lionel', acc)).toBe(true));
  it('tolère une faute', () => expect(matchesAnswer('Lionel Putine', acc)).toBe(true));
  it('refuse un seul des deux', () => expect(matchesAnswer('Lionel', acc)).toBe(false));
  it('refuse le vrai nom', () => expect(matchesAnswer('Lionel Messi', acc)).toBe(false));
  it('refuse le vrai nom de l’autre', () => expect(matchesAnswer('Vladimir Poutine', acc)).toBe(false));
  it('accepte une variante listée', () => expect(matchesAnswer('Kirghizistan', ['Kirghizstan', 'Kirghizistan'])).toBe(true));
  it('tolère 2 fautes sur un nom long', () => expect(matchesAnswer('Thomas Exarcopoulo', ['Thomas EXARCHOPOULOS'])).toBe(true));
  it('refuse une saisie vide', () => expect(matchesAnswer('   ', acc)).toBe(false));
  it('accepte oe pour œ', () => expect(matchesAnswer('Coeur', ['Cœur'])).toBe(true));
  it('accepte Oedipe pour Œdipe', () => expect(matchesAnswer('Oedipe Roi', ['Œdipe ROI'])).toBe(true));
  it('accepte ae pour æ avec une faute', () => expect(matchesAnswer('Laetitia Mesi', ['Lætitia MESSI'])).toBe(true));
});
