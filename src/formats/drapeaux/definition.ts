import { z } from 'zod'
import { findCountry } from '@/lib/countries'
import { normalizeAnswer } from '@/lib/matching'
import type { FormatDef } from '../types'

export interface DrapeauxContent {
  /** ISO 3166-1 alpha-2 en minuscules, ou '' pour un drapeau personnalisé */
  countryCode: string
  country: string
  aliases: string[]
  flagImage: string
  anecdote?: string
  note?: string
}

const nonEmpty = z.string().trim().min(1)

const schema: z.ZodType<DrapeauxContent> = z.object({
  countryCode: z.string().regex(/^([a-z]{2})?$/),
  country: nonEmpty,
  aliases: z.array(z.string()),
  flagImage: nonEmpty,
  anecdote: z.string().optional(),
  note: z.string().optional(),
})

export const drapeaux: FormatDef<DrapeauxContent> = {
  id: 'drapeaux',
  label: 'Drapeaux',
  schema,
  steps: 3,
  speed: {
    openStep: 0,
    revealStep: 1,
    acceptedAnswers: (c) => [c.country, ...c.aliases],
    // Refuse un autre pays reconnu (Islande pour Irlande, Zambie pour Gambie), sauf variante saisie par l'animateur.
    rejects(c, input) {
      const found = findCountry(input)
      if (!found) return false
      const norm = normalizeAnswer(input)
      if ([c.country, ...c.aliases].some((a) => normalizeAnswer(a) === norm)) return false
      return c.countryCode ? found.code !== c.countryCode : normalizeAnswer(found.name) !== normalizeAnswer(c.country)
    },
  },
  // Allow-list explicite par étape : ne jamais étaler `content`.
  publicView(c, step) {
    const view: Record<string, unknown> = { flagImage: c.flagImage }
    if (step >= 1) view.country = c.country
    if (step >= 2 && c.anecdote && c.anecdote.trim() !== '') view.anecdote = c.anecdote
    return view
  },
  hostView: (c) => ({ answer: [c.country, ...c.aliases].join(' / '), notes: c.note }),
  summary: (c) => c.country,
}
