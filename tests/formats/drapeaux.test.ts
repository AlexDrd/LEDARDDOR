import { describe, expect, it } from 'vitest'
import { drapeaux, type DrapeauxContent } from '@/formats/drapeaux/definition'
import { getFormat, isFormatId, resolveSteps } from '@/formats/registry'
import { matchesAnswer } from '@/lib/matching'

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
  it('étape 1 : anecdote en même temps que le pays, si non vide', () => {
    expect(drapeaux.publicView(c, 0)).not.toHaveProperty('anecdote')
    expect(drapeaux.publicView(c, 1)).toHaveProperty('anecdote', 'Bleu blanc rouge')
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
    // Deux étapes : le drapeau, puis le pays et l'anecdote ensemble.
    expect(resolveSteps(getFormat('drapeaux') as never, c)).toBe(2)
    expect(resolveSteps(getFormat('drapeaux') as never, { ...c, anecdote: ' ' })).toBe(2)
    expect(isFormatId('drapeaux')).toBe(true)
    expect(isFormatId('xyz')).toBe(false)
  })
})

describe('Drapeaux : orthographe exacte', () => {
  const ie: DrapeauxContent = { countryCode: 'ie', country: 'Irlande', aliases: ['Eire'], flagImage: 'ie.png' }
  const ok = (c: DrapeauxContent, input: string) => matchesAnswer(input, drapeaux.speed!.acceptedAnswers(c), { anyOrder: drapeaux.speed!.anyOrder })
  it('le pays ou une variante, sans tenir compte des majuscules ni des accents', () => {
    expect(ok(ie, 'irlande')).toBe(true)
    expect(ok(ie, 'ÉIRE')).toBe(true)
  })
  it('aucune faute de frappe, aucun pays voisin', () => {
    expect(ok(ie, 'Irland')).toBe(false)
    expect(ok(ie, 'Islande')).toBe(false)
    const dj: DrapeauxContent = { countryCode: 'dj', country: 'Djibouti', aliases: [], flagImage: 'dj.png' }
    expect(ok(dj, 'Djibouto')).toBe(false)
  })
})
