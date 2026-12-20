import { describe, expect, it } from 'vitest'
import { raciste, type RacisteContent } from '@/formats/raciste/definition'
import { matchesAnswer } from '@/lib/matching'
import { NotEnoughError, seeded } from '@/lib/generate/random'
import { pickPongistes, pongisteAnecdote, racisteContent } from '@/lib/generate/raciste'
import { nationalitiesOf } from '@/lib/nationalities'
import { TEAM_COUNTRIES, teamCountry } from '@/lib/pongistes'
import type { RefPongiste } from '@/data/reference/types'

const c: RacisteContent = { name: 'Han Ying', photo: 'p.jpg', country: 'Allemagne', aliases: [], anecdote: 'Née à Anshan (Chine)', note: 'secret' }

describe('format Le jeu du raciste', () => {
  it('deux étapes : la tête avec son nom (réponses ouvertes), puis le pays avec son petit drapeau', () => {
    expect(raciste.steps).toBe(2)
    expect(raciste.speed).toMatchObject({ openStep: 0, revealStep: 1 })
    expect(raciste.publicView(c, 0)).toEqual({ photo: 'p.jpg', name: 'Han Ying' })
    expect(raciste.publicView(c, 1)).toEqual({
      photo: 'p.jpg', name: 'Han Ying', country: 'Allemagne', flag: 'https://flagcdn.com/w160/de.png', anecdote: 'Née à Anshan (Chine)',
    })
  })
  it('drapeau des nations britanniques ; pas de drapeau pour un pays inconnu', () => {
    expect(raciste.publicView({ ...c, country: 'Angleterre' }, 1).flag).toBe('https://flagcdn.com/w160/gb-eng.png')
    expect(raciste.publicView({ ...c, country: 'Atlantide' }, 1)).not.toHaveProperty('flag')
  })
  it('jamais la note ni les variantes à l’écran ; l’animateur voit la réponse et le nom', () => {
    for (const step of [0, 1]) for (const k of ['note', 'aliases']) expect(raciste.publicView(c, step)).not.toHaveProperty(k)
    expect(raciste.hostView(c)).toEqual({ answer: 'Allemagne', notes: 'Han Ying — secret' })
  })
  it('cadrage de la photo : enregistré et transmis à l’écran ; invalide refusé', () => {
    const framed = { ...c, focus: { x: 60, y: 20, zoom: 1.8 } }
    expect(raciste.schema.safeParse(framed).success).toBe(true)
    expect(raciste.publicView(framed, 0)).toMatchObject({ focus: { x: 60, y: 20, zoom: 1.8 } })
    expect(raciste.schema.safeParse({ ...c, focus: { x: 60, y: 20, zoom: 9 } }).success).toBe(false)
  })
  it('schéma : nom, photo et pays obligatoires', () => {
    expect(raciste.schema.safeParse(c).success).toBe(true)
    for (const k of ['name', 'photo', 'country'] as const) expect(raciste.schema.safeParse({ ...c, [k]: ' ' }).success).toBe(false)
  })
  it('la nationalité vaut le pays, au masculin comme au féminin', () => {
    const ok = (country: string, text: string) => matchesAnswer(text, raciste.speed!.acceptedAnswers({ ...c, country }))
    for (const t of ['Allemagne', 'allemand', 'ALLEMANDE']) expect(ok('Allemagne', t)).toBe(true)
    for (const [country, text] of [['Brésil', 'bresilienne'], ['Corée du Sud', 'sud coréen'], ['Corée du Sud', 'coréenne'], ['Pays-Bas', 'hollandais'], ['Hong Kong', 'hongkongaise'], ['Grèce', 'grecque'], ['Macédoine du Nord', 'macédonien du nord'], ['Angleterre', 'britannique']]) expect(ok(country, text), text).toBe(true)
    expect(ok('Allemagne', 'chinois')).toBe(false)
    expect(ok('Chine', 'taiwanais')).toBe(false)
  })
  it('tous les pays de jeu ont une nationalité', () => {
    expect(TEAM_COUNTRIES.filter((x) => nationalitiesOf(x.name).length === 0).map((x) => x.name)).toEqual([])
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
  it('environ une tête sur trois est un leurre (un Chinois pour la Chine), sinon un piège ; une famille épuisée, l’autre complète', () => {
    const traps = Array.from({ length: 60 }, (_, i) => p(`Piège ${i}`, ['de', 'fr', 'lu', 'br'][i % 4]))
    const decoys = Array.from({ length: 60 }, (_, i) => p(`Leurre ${i}`, ['cn', 'jp', 'kr'][i % 3], { decoy: true }))
    let picked = 0
    let decoyCount = 0
    for (let s = 0; s < 200; s++) {
      const heads = pickPongistes([...traps, ...decoys], new Set(), seeded(s))
      picked += heads.length
      decoyCount += heads.filter((h) => h.decoy).length
    }
    expect(decoyCount / picked).toBeGreaterThan(0.25)
    expect(decoyCount / picked).toBeLessThan(0.42)
    expect(pickPongistes(decoys, new Set(), seeded(3)).every((h) => h.decoy)).toBe(true)
    expect(pickPongistes(traps.slice(0, 3), new Set(), seeded(3)).every((h) => !h.decoy)).toBe(true)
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
