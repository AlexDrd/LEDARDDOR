import { describe, expect, it } from 'vitest'
import { raciste, type RacisteContent } from '@/formats/raciste/definition'
import { matchesAnswer } from '@/lib/matching'
import { NotEnoughError, seeded } from '@/lib/generate/random'
import { pickPongistes, pongisteAnecdote, racisteContent } from '@/lib/generate/raciste'
import { teamCountry } from '@/lib/pongistes'
import type { RefPongiste } from '@/data/reference/types'

const c: RacisteContent = { name: 'Han Ying', photo: 'p.jpg', country: 'Allemagne', aliases: [], anecdote: 'Née à Anshan (Chine)', note: 'secret' }

describe('format Le jeu du raciste', () => {
  it('trois étapes : la tête, le nom en indice (réponses encore ouvertes), puis le pays', () => {
    expect(raciste.steps).toBe(3)
    expect(raciste.speed).toMatchObject({ openStep: 0, revealStep: 2 })
    expect(raciste.publicView(c, 0)).toEqual({ photo: 'p.jpg' })
    expect(raciste.publicView(c, 1)).toEqual({ photo: 'p.jpg', name: 'Han Ying' })
    expect(raciste.publicView(c, 2)).toEqual({ photo: 'p.jpg', name: 'Han Ying', country: 'Allemagne', anecdote: 'Née à Anshan (Chine)' })
  })
  it('jamais la note ni les variantes à l’écran ; l’animateur voit la réponse et le nom', () => {
    for (const step of [0, 1, 2]) for (const k of ['note', 'aliases']) expect(raciste.publicView(c, step)).not.toHaveProperty(k)
    expect(raciste.hostView(c)).toEqual({ answer: 'Allemagne', notes: 'Han Ying — secret' })
  })
  it('schéma : nom, photo et pays obligatoires', () => {
    expect(raciste.schema.safeParse(c).success).toBe(true)
    for (const k of ['name', 'photo', 'country'] as const) expect(raciste.schema.safeParse({ ...c, [k]: ' ' }).success).toBe(false)
  })
  it('Angleterre : Royaume-Uni accepté aussi, sans accents ni casse', () => {
    const eng = teamCountry('gb-eng')!
    const content = { ...c, country: eng.name, aliases: eng.aliases }
    expect(matchesAnswer('royaume uni', raciste.speed!.acceptedAnswers(content))).toBe(true)
    expect(matchesAnswer('angleterre', raciste.speed!.acceptedAnswers(content))).toBe(true)
    expect(matchesAnswer('chine', raciste.speed!.acceptedAnswers(content))).toBe(false)
  })
})

const p = (name: string, countryCode: string, extra: Partial<RefPongiste> = {}): RefPongiste => ({
  id: `Q${name.length}${countryCode}`, name, sex: 'F', countryCode, bornIn: 'Chine', fame: 10, source: 'https://fr.wikipedia.org/wiki/X', image: 'https://upload.wikimedia.org/x.jpg', ...extra,
})

describe('tirage des têtes', () => {
  const pool = [p('A', 'de'), p('B', 'de'), p('C', 'de'), p('D', 'fr'), p('E', 'lu')]
  it('3 têtes de pays différents tant que possible, jamais une déjà dans la banque', () => {
    for (let s = 0; s < 20; s++) {
      const heads = pickPongistes(pool, new Set(['e']), seeded(s))
      expect(heads).toHaveLength(3)
      expect(heads.map((h) => h.name)).not.toContain('E')
      expect(new Set(heads.map((h) => h.countryCode)).size).toBe(2) // de + fr : il ne reste que deux pays
    }
  })
  it('plus assez de têtes inédites : erreur lisible', () => {
    expect(() => pickPongistes(pool, new Set(['a', 'b', 'c']), seeded(1))).toThrow(NotEnoughError)
  })
  it('anecdote : ville et pays de naissance, classement accordé', () => {
    expect(pongisteAnecdote(p('Han Ying', 'de', { birthPlace: 'Anshan', rank: 16 }))).toBe('Née à Anshan (Chine) · n° 16 mondiale')
    expect(pongisteAnecdote(p('X', 'de', { sex: 'M', bornIn: 'Brésil' }))).toBe('Pays de naissance : Brésil')
  })
  it('contenu : pays en français et ses variantes', () => {
    expect(racisteContent(p('Li Jie', 'nl'), 'copie/x.jpg')).toEqual({
      name: 'Li Jie', photo: 'copie/x.jpg', country: 'Pays-Bas', aliases: ['Hollande'], anecdote: 'Pays de naissance : Chine',
    })
  })
})
