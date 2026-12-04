import { describe, expect, it } from 'vitest'
import { drapeaux, type DrapeauxContent } from '@/formats/drapeaux/definition'
import { getFormat, isFormatId } from '@/formats/registry'

const c: DrapeauxContent = { countryCode: 'fr', country: 'France', aliases: ['République française'], flagImage: 'a.jpg', anecdote: 'Bleu blanc rouge', note: 'secret' }

describe('format Drapeaux', () => {
  it('schéma : accepte un contenu valide et un drapeau personnalisé', () => {
    expect(drapeaux.schema.safeParse({ countryCode: 'fr', country: 'France', aliases: [], flagImage: 'a.jpg' }).success).toBe(true)
    expect(drapeaux.schema.safeParse({ countryCode: '', country: 'France', aliases: [], flagImage: 'a.jpg' }).success).toBe(true)
  })
  it('schéma : refuse les contenus invalides', () => {
    const base = { countryCode: 'fr', country: 'France', aliases: [], flagImage: 'a.jpg' }
    expect(drapeaux.schema.safeParse({ ...base, country: '' }).success).toBe(false)
    expect(drapeaux.schema.safeParse({ ...base, country: '   ' }).success).toBe(false)
    expect(drapeaux.schema.safeParse({ ...base, flagImage: '' }).success).toBe(false)
    expect(drapeaux.schema.safeParse({ ...base, countryCode: 'FRA' }).success).toBe(false)
  })
  it('réponses acceptées', () => {
    expect(drapeaux.speed!.acceptedAnswers(c)).toEqual(['France', 'République française'])
  })
  it('étape 0 : seulement le drapeau', () => {
    expect(drapeaux.publicView(c, 0)).toEqual({ flagImage: 'a.jpg' })
  })
  it('étape 1 : pays, sans fuite', () => {
    const v = drapeaux.publicView(c, 1)
    expect(v).toHaveProperty('country', 'France')
    for (const k of ['aliases', 'note', 'countryCode']) expect(v).not.toHaveProperty(k)
  })
  it('étape 2 : anecdote si non vide', () => {
    expect(drapeaux.publicView(c, 2)).toHaveProperty('anecdote', 'Bleu blanc rouge')
    expect(drapeaux.publicView({ ...c, anecdote: '' }, 2)).not.toHaveProperty('anecdote')
    expect(drapeaux.publicView({ ...c, anecdote: undefined }, 2)).not.toHaveProperty('anecdote')
  })
  it('summary et hostView', () => {
    expect(drapeaux.summary(c)).toBe('France')
    expect(drapeaux.hostView(c).answer).toBe('France / République française')
    expect(drapeaux.hostView(c).notes).toBe('secret')
  })
  it('registre', () => {
    expect(getFormat('drapeaux').steps).toBe(3)
    expect(isFormatId('drapeaux')).toBe(true)
    expect(isFormatId('xyz')).toBe(false)
  })
})

describe('Drapeaux : pays voisins refusés (rejects)', () => {
  const ie: DrapeauxContent = { countryCode: 'ie', country: 'Irlande', aliases: ['Eire'], flagImage: 'ie.png' }
  const gm: DrapeauxContent = { countryCode: 'gm', country: 'Gambie', aliases: [], flagImage: 'gm.png' }
  const rejects = (c: DrapeauxContent, input: string) => drapeaux.speed!.rejects!(c, input)

  it('Islande refusée pour Irlande, Zambie refusée pour Gambie', () => {
    expect(rejects(ie, 'Islande')).toBe(true)
    expect(rejects(gm, 'Zambie')).toBe(true)
  })
  it('« irlande », « Irland » et un alias acceptés pour Irlande', () => {
    expect(rejects(ie, 'irlande')).toBe(false)
    expect(rejects(ie, 'Irland')).toBe(false)
    expect(rejects(ie, 'EIRE')).toBe(false)
  })
  it('drapeau personnalisé : compare au nom saisi', () => {
    const custom: DrapeauxContent = { countryCode: '', country: 'Angleterre', aliases: [], flagImage: 'en.png' }
    expect(rejects(custom, 'Royaume-Uni')).toBe(true)
    expect(rejects(custom, 'Angleterre')).toBe(false)
    expect(rejects({ ...custom, country: 'Irlande' }, 'irlande')).toBe(false)
    expect(rejects({ ...custom, country: 'Irlande' }, 'Islande')).toBe(true)
  })
  it('une variante saisie par l’animateur reste acceptée même si c’est un autre pays', () => {
    const cd: DrapeauxContent = { countryCode: 'cd', country: 'République démocratique du Congo', aliases: ['Congo'], flagImage: 'cd.png' }
    expect(rejects(cd, 'Congo')).toBe(false)
  })
})
