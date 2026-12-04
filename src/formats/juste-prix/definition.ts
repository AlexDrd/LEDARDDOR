import { z } from 'zod'
import type { FormatDef } from '../types'
import { formatDisplayNumber } from '../comparaison/parse-number'

export interface JustePrixItem { id: string; name: string; description?: string; image: string; price: number }
export interface JustePrixContent { items: JustePrixItem[]; seconds: number; source?: string; note?: string }

const nonEmpty = z.string().trim().min(1)
const itemSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{6}$/),
  name: nonEmpty,
  description: z.string().trim().optional().transform((d) => d || undefined),
  image: nonEmpty,
  price: z.number().int().min(0).max(10_000_000),
})

const schema: z.ZodType<JustePrixContent> = z.object({
  items: z.array(itemSchema).min(1).max(6),
  seconds: z.number().int().min(10).max(180),
  source: z.string().regex(/^https?:\/\/\S+$/).optional(),
  note: z.string().optional(),
}).refine((c) => new Set(c.items.map((i) => i.id)).size === c.items.length, { message: 'Identifiants en double', path: ['items'] })

export const totalPrice = (c: JustePrixContent): number => c.items.reduce((sum, i) => sum + i.price, 0)

/** Entier de 0 à 999 999 999, espaces (y compris insécables) ignorés ; `null` sinon. */
export function parseGuess(text: string): number | null {
  const clean = text.replace(/\s/g, '')
  if (!/^\d{1,9}$/.test(clean)) return null
  return Number(clean)
}

export const justePrix: FormatDef<JustePrixContent> = {
  id: 'juste-prix',
  label: 'Juste Prix',
  schema,
  steps: (c) => c.items.length + 3,
  turns: {
    openStep: 1,
    revealStep: 2,
    seconds: (c) => c.seconds,
    parse: parseGuess,
    judge: (c, value) => {
      const total = totalPrice(c)
      return value < total ? 'plus' : value > total ? 'moins' : 'exact'
    },
  },
  // Allow-list explicite : aucun prix avant la révélation, ni note ni source.
  publicView(c, step) {
    const n = c.items.length
    const view: Record<string, unknown> = {
      items: c.items.map((i) => ({
        id: i.id, name: i.name, image: i.image,
        ...(i.description ? { description: i.description } : {}),
      })),
    }
    if (step >= 2) view.prices = c.items.slice(0, Math.min(step - 1, n)).map((i) => i.price)
    if (step >= n + 2) {
      view.total = totalPrice(c)
      view.final = true
    }
    return view
  },
  hostView(c) {
    const lines = c.items.map((i) => `${i.name} — ${formatDisplayNumber(i.price)} €`)
    return {
      answer: [...lines, `Total : ${formatDisplayNumber(totalPrice(c))} €`].join('\n'),
      notes: [c.note, c.source]
        .filter((x): x is string => !!x && x.trim() !== '')
        .map((x) => x.trim())
        .join('\n'),
    }
  },
  summary: (c) => `${c.items.map((i) => i.name).join(', ')} (${c.items.length} objets)`,
}
