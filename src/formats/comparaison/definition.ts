import { z } from 'zod'
import type { FormatDef } from '../types'

export interface ComparaisonItem { name: string; image: string; value: number; source: string }
export interface ComparaisonContent {
  prompt: string
  direction: 'max' | 'min'
  unit: string
  seconds: number
  pairs: { a: ComparaisonItem; b: ComparaisonItem }[]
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
  pairs: z.array(z.object({ a: itemSchema, b: itemSchema })).min(1).max(10),
  note: z.string().optional(),
})

export function pairWinner(c: ComparaisonContent, i: number): 'A' | 'B' | 'both' {
  const { a, b } = c.pairs[i]
  if (a.value === b.value) return 'both'
  const aWins = c.direction === 'max' ? a.value > b.value : a.value < b.value
  return aWins ? 'A' : 'B'
}

const fmt = (it: ComparaisonItem, unit: string) => `${it.name} ${it.value}${unit ? ` ${unit}` : ''}`

export const comparaison: FormatDef<ComparaisonContent> = {
  id: 'comparaison',
  label: 'Comparaison',
  schema,
  steps: (c) => 1 + 2 * c.pairs.length,
  team: {
    rounds: (c) => c.pairs.map((_, i) => ({ openStep: 1 + 2 * i, revealStep: 2 + 2 * i })),
    seconds: (c) => c.seconds,
    isValid: (_c, _i, text) => text === 'A' || text === 'B',
    score: (c, i, text) => {
      const w = pairWinner(c, i)
      return w === 'both' || text === w ? 1 : 0
    },
  },
  // Allow-list explicite par étape : ne jamais étaler `content` (ni source, ni note, ni valeurs avant la révélation).
  publicView(c, step) {
    if (step <= 0) return { prompt: c.prompt }
    const i = Math.min(Math.floor((step - 1) / 2), c.pairs.length - 1)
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
  hostView: (c) => ({
    answer: c.pairs
      .map((p, i) => {
        const w = pairWinner(c, i)
        return `${i + 1}. ${w === 'both' ? 'A ou B' : w} — ${fmt(p.a, c.unit)} / ${fmt(p.b, c.unit)}`
      })
      .join('\n'),
    notes: [c.note, ...c.pairs.flatMap((p) => [p.a.source, p.b.source])]
      .filter((x): x is string => !!x && x.trim() !== '')
      .join('\n'),
  }),
  summary: (c) => `${c.prompt} (${c.pairs.length} paire${c.pairs.length > 1 ? 's' : ''})`,
}
