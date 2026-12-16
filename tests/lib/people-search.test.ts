import { describe, expect, it } from 'vitest'
import type { RefPerson } from '@/data/reference/types'
import { phonetic, searchRefPeople } from '@/lib/people-search'
import { loadReference } from '@/data/reference'

const IMG = 'https://upload.wikimedia.org/wikipedia/commons/2/2b/X.jpg'
const p = (name: string, views: number, category: RefPerson['category'] = 'sport'): RefPerson => ({ id: name, name, category, fame: 50, views, image: IMG })

describe('recherche dans la base de personnes', () => {
  const base = [
    p('Olivier Giroud', 884), p('Françoise Giroud', 300, 'histoire'), p('Olivier Minne', 900, 'tele'),
    p('Jean-Pierre Papin', 400), p('Mario', 5000, 'jeu-video'), p('Kylian Mbappé', 5556),
    p('Zinédine Zidane', 3000), p('Jean Dujardin', 2500, 'cinema'), p('Olivia Ruiz', 2000, 'musique'), p('Maïté', 600, 'tele'),
  ]
  const names = (q: string) => searchRefPeople(base, q).map((x) => x.name)
  it('chaque mot tapé est un début de mot du nom, dans n’importe quel ordre', () => {
    expect(names('oliv gir')).toEqual(['Olivier Giroud'])
    expect(names('gir oli')).toEqual(['Olivier Giroud'])
    expect(names('giroud')).toEqual(['Olivier Giroud', 'Françoise Giroud'])
  })
  it('accents, majuscules et traits d’union ignorés', () => {
    expect(names('MBAPPE')).toEqual(['Kylian Mbappé'])
    expect(names('pierre pap')).toEqual(['Jean-Pierre Papin'])
  })
  it('le nom qui commence par la saisie d’abord, puis les plus connus en France ; l’approché ensuite', () => {
    expect(names('olivier')).toEqual(['Olivier Minne', 'Olivier Giroud', 'Olivia Ruiz'])
  })
  it('lettres présentes dans le nom (3 lettres au moins)', () => {
    expect(names('rou')).toContain('Olivier Giroud')
    expect(names('ou')).not.toContain('Olivier Giroud')
  })
  it('une lettre fausse, en trop ou en moins', () => {
    expect(names('oliver giroud')[0]).toBe('Olivier Giroud')
    expect(names('zidanne')).toEqual(['Zinédine Zidane'])
    expect(names('girod')).toContain('Olivier Giroud')
    expect(names('mbape')).toEqual(['Kylian Mbappé'])
  })
  it('à l’oreille (phonétique française)', () => {
    expect(names('jirou')).toContain('Olivier Giroud')
    expect(names('dujardain')).toEqual(['Jean Dujardin'])
    expect(names('maitai')).toContain('Maïté')
    expect(phonetic('giroud')).toBe(phonetic('jirou'))
    expect(phonetic('philippe')).toBe(phonetic('filipe'))
    expect(phonetic('cédric')).toBe(phonetic('sedrik'))
    expect(phonetic('Dujardain')).toBe(phonetic('Dujardin'))
  })
  it('pas de bruit : une saisie sans rapport ne propose rien', () => {
    expect(names('xqzw')).toEqual([])
    expect(names('ol')).toEqual(['Olivia Ruiz', 'Olivier Minne', 'Olivier Giroud'])
  })
  it('jamais de personnage dessiné ; saisie vide = rien', () => {
    expect(names('mario')).toEqual([])
    expect(names('  ')).toEqual([])
  })
  it('vraie base : Olivier Giroud dès « olivier gi », et malgré les fautes', () => {
    const real = (q: string) => searchRefPeople(loadReference().people, q, 8).map((x) => x.name)
    expect(real('olivier gi')).toContain('Olivier Giroud')
    expect(real('olivier jirou')).toContain('Olivier Giroud')
    expect(real('zidanne')).toContain('Zinédine Zidane')
    expect(real('omar si')).toContain('Omar Sy')
  })
  it('vraie base : rapide (moins de 100 ms par recherche)', () => {
    const people = loadReference().people
    searchRefPeople(people, 'chauffe')
    const t0 = performance.now()
    for (const q of ['oliv', 'jirou', 'dujardain', 'mbape', 'zidanne']) searchRefPeople(people, q)
    expect((performance.now() - t0) / 5).toBeLessThan(100)
  })
})
