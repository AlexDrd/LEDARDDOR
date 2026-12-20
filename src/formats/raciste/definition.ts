import { z } from 'zod'
import type { FormatDef } from '../types'
import { nationalitiesOf } from '@/lib/nationalities'
import { smallFlagOf } from '@/lib/pongistes'
import { photoFocusSchema, type PhotoFocus } from '@/lib/photo-focus'

/** Le jeu du raciste : une tête de pongiste, il faut trouver le pays pour lequel il ou elle joue. */
export interface RacisteContent {
  /** Nom du joueur ou de la joueuse, affiché avec sa photo. */
  name: string
  photo: string
  /** Cadrage de la photo (point du visage et zoom), réglé dans l'atelier ; sans lui, montrée en entier. */
  focus?: PhotoFocus
  /** Pays pour lequel il ou elle joue (la réponse), et ses variantes acceptées. */
  country: string
  aliases: string[]
  /** Affichée avec le pays : lieu de naissance, classement… */
  anecdote?: string
  note?: string
}

const nonEmpty = z.string().trim().min(1)

const schema: z.ZodType<RacisteContent> = z.object({
  name: nonEmpty.max(80),
  photo: nonEmpty,
  focus: photoFocusSchema.optional(),
  country: nonEmpty.max(80),
  aliases: z.array(z.string()),
  anecdote: z.string().max(200).optional(),
  note: z.string().optional(),
})

export const raciste: FormatDef<RacisteContent> = {
  id: 'raciste',
  label: 'Le jeu du raciste',
  schema,
  // La tête avec son nom (on répond), puis le pays avec son petit drapeau.
  steps: 2,
  speed: {
    openStep: 0,
    revealStep: 1,
    // Le pays ou la nationalité (« Allemagne », « allemand », « allemande »).
    acceptedAnswers: (c) => [c.country, ...c.aliases, ...nationalitiesOf(c.country)],
    wrongEverywhere: true,
  },
  // Allow-list explicite par étape : ne jamais étaler `content`.
  publicView(c, step) {
    const view: Record<string, unknown> = { photo: c.photo, name: c.name, ...(c.focus ? { focus: c.focus } : {}) }
    if (step < 1) return view
    view.country = c.country
    const flag = smallFlagOf(c.country)
    if (flag) view.flag = flag
    if (c.anecdote && c.anecdote.trim() !== '') view.anecdote = c.anecdote
    return view
  },
  hostView: (c) => ({ answer: [c.country, ...c.aliases].join(' / '), notes: [c.name, c.note].filter(Boolean).join(' — ') }),
  summary: (c) => `${c.name} (${c.country})`,
}
