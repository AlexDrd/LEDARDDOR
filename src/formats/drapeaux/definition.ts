import { z } from 'zod'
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
  label: 'DRAPEAUX DU MONDE',
  schema,
  // Le drapeau, puis le pays avec son anecdote (en même temps).
  steps: 2,
  speed: {
    openStep: 0,
    revealStep: 1,
    // Orthographe exacte : le nom du pays ou l'une de ses variantes (Eire, Kirghizstan…), rien d'approchant.
    acceptedAnswers: (c) => [c.country, ...c.aliases],
  },
  // Allow-list explicite par étape : ne jamais étaler `content`.
  publicView(c, step) {
    const view: Record<string, unknown> = { flagImage: c.flagImage }
    if (step >= 1) view.country = c.country
    if (step >= 1 && c.anecdote && c.anecdote.trim() !== '') view.anecdote = c.anecdote
    return view
  },
  hostView: (c) => ({ answer: [c.country, ...c.aliases].join(' / '), notes: c.note }),
  summary: (c) => c.country,
}
