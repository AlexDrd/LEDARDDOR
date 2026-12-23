import { z } from 'zod'
import type { FormatDef } from '../types'
import { formatDisplayNumber } from './parse-number'

export interface ComparaisonItem { name: string; image: string; value: number; source: string }
export interface ComparaisonContent {
  prompt: string
  direction: 'max' | 'min'
  unit: string
  seconds: number
  /** `note` : explication de la paire, pour l'animateur seul (montrée sur la télécommande pendant cette paire). */
  pairs: { a: ComparaisonItem; b: ComparaisonItem; note?: string }[]
  note?: string
}

const nonEmpty = z.string().trim().min(1)
const itemSchema = z.object({
  name: nonEmpty,
  image: nonEmpty,
  value: z.number().finite(),
  source: z.string().regex(/^https?:\/\/\S+$/),
})

const schema: z.ZodType<ComparaisonContent> = z.object({
  prompt: nonEmpty,
  direction: z.enum(['max', 'min']),
  unit: z.string(),
  seconds: z.number().int().min(5).max(120),
  pairs: z.array(z.object({ a: itemSchema, b: itemSchema, note: z.string().trim().optional().transform((n) => n || undefined) })).min(1).max(10),
  note: z.string().optional(),
})

export function pairWinner(c: ComparaisonContent, i: number): 'A' | 'B' | 'both' {
  const { a, b } = c.pairs[i]
  if (a.value === b.value) return 'both'
  const aWins = c.direction === 'max' ? a.value > b.value : a.value < b.value
  return aWins ? 'A' : 'B'
}

const fmt = (it: ComparaisonItem, unit: string) => `${it.name} ${formatDisplayNumber(it.value)}${unit ? ` ${unit}` : ''}`

/** Paire affichée à l'étape `step` (0 = consigne : la première paire). */
const pairAt = (c: ComparaisonContent, step = 0) =>
  Math.min(step <= 0 ? 0 : Math.floor((step - 1) / 2), c.pairs.length - 1)

export const comparaison: FormatDef<ComparaisonContent> = {
  id: 'comparaison',
  label: 'LA TAILLE, ÇA COMPTE ?',
  schema,
  steps: (c) => 1 + 2 * c.pairs.length,
  team: {
    rounds: (c) => c.pairs.map((_, i) => ({ openStep: 1 + 2 * i, revealStep: 2 + 2 * i })),
    seconds: (c) => c.seconds,
    autoReveal: true,
    allWrongFxMs: 1500,
    isValid: (_c, _i, text) => text === 'A' || text === 'B',
    score: (c, i, text) => {
      const w = pairWinner(c, i)
      return w === 'both' || text === w ? 1 : 0
    },
    sample: (_c, _i, rand) => (rand() < 0.5 ? 'A' : 'B'),
    perfect: (c, answers) => answers.length === c.pairs.length && answers.every((text, i) => {
      const w = pairWinner(c, i)
      return text !== undefined && (w === 'both' || text === w)
    }),
  },
  // Allow-list explicite par étape : ne jamais étaler `content` (ni source, ni note, ni valeurs avant la révélation).
  publicView(c, step) {
    if (step <= 0) return { prompt: c.prompt }
    const i = pairAt(c, step)
    const { a, b } = c.pairs[i]
    const view: Record<string, unknown> = {
      prompt: c.prompt, pairIndex: i, pairCount: c.pairs.length,
      a: { name: a.name, image: a.image }, b: { name: b.name, image: b.image },
    }
    if (step % 2 === 0) {
      view.unit = c.unit
      view.a = { name: a.name, image: a.image, value: a.value }
      view.b = { name: b.name, image: b.image, value: b.value }
      view.winner = pairWinner(c, i)
    }
    return view
  },
  // Télécommande : seulement la paire en cours (réponse avec les valeurs), puis sa note et celle de la question.
  hostView(c, step) {
    const i = pairAt(c, step)
    const p = c.pairs[i]
    const w = pairWinner(c, i)
    return {
      answer: `Paire ${i + 1}/${c.pairs.length} : ${w === 'both' ? 'Égalité' : w} — ${fmt(p.a, c.unit)} / ${fmt(p.b, c.unit)}`,
      // Les sources restent dans l'atelier : à l'animateur, seulement les notes (celle de la paire d'abord).
      notes: [p.note?.trim(), c.note?.trim()].filter(Boolean).join('\n'),
    }
  },
  summary: (c) => `${c.prompt} (${c.pairs.length} paire${c.pairs.length > 1 ? 's' : ''})`,
}
