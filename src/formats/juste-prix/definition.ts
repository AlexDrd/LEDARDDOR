import { z } from 'zod'
import type { FormatDef } from '../types'
import { closestGuess, euro, nearBonus } from './view-logic'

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
  // 0 présentation · 1 propositions · 2 total · 3 ticket (prix cachés) · 4 tous les prix d'un coup.
  steps: () => 5,
  turns: {
    openStep: 1,
    revealStep: 2,
    seconds: (c) => c.seconds,
    parse: parseGuess,
    judge: (c, value) => {
      const total = totalPrice(c)
      return value < total ? 'plus' : value > total ? 'moins' : 'exact'
    },
    // Au moins deux fois trop haut ou trop bas.
    wild(c, value) {
      const total = totalPrice(c)
      return value !== total && (value >= total * 2 || value * 2 <= total) ? euro(value) : null
    },
    // Comme des joueurs : un prix au hasard entre le plus haut « c'est plus » et le plus bas « c'est moins »
    // (au départ, entre la moitié et une fois et demie le total).
    sample(c, history, rand) {
      const total = totalPrice(c)
      const lows = history.filter((h) => h.verdict === 'plus').map((h) => h.value)
      const highs = history.filter((h) => h.verdict === 'moins').map((h) => h.value)
      const lo = lows.length ? Math.max(...lows) + 1 : Math.floor(total * 0.5)
      const hi = highs.length ? Math.min(...highs) - 1 : Math.ceil(total * 1.5)
      return String(Math.max(0, Math.round(lo + rand() * Math.max(0, hi - lo))))
    },
    // Personne n'a trouvé : la seule équipe la plus proche (la première en cas d'égalité) gagne 1 point à moins de 5 %, 2 à moins de 1 %.
    bonus(c, guesses) {
      const total = totalPrice(c)
      if (guesses.some((g) => g.value === total)) return null
      const best = closestGuess(guesses.map((g) => ({ ...g, verdict: g.value < total ? 'plus' : 'moins' })), total)
      const points = best ? nearBonus(best.gap, total) : 0
      return best && points > 0 ? { teamId: best.guess.teamId, points } : null
    },
  },
  // Allow-list explicite : aucun prix avant la révélation, ni note ni source.
  // Révélation : le total d'abord (étape 2), puis le ticket de caisse, prix cachés (étape 3), puis tous les prix (étape 4).
  publicView(c, step) {
    const view: Record<string, unknown> = {
      items: c.items.map((i) => ({
        id: i.id, name: i.name, image: i.image,
        ...(i.description ? { description: i.description } : {}),
      })),
    }
    if (step >= 2) {
      view.total = totalPrice(c)
      view.prices = step >= 4 ? c.items.map((i) => i.price) : []
    }
    if (step >= 3) view.ticket = true
    if (step >= 4) view.final = true
    return view
  },
  hostView(c) {
    const lines = c.items.map((i) => `${i.name} — ${euro(i.price)}`)
    return {
      answer: [...lines, `Total : ${euro(totalPrice(c))}`].join('\n'),
      notes: [c.note, c.source]
        .filter((x): x is string => !!x && x.trim() !== '')
        .map((x) => x.trim())
        .join('\n'),
    }
  },
  summary: (c) => `${c.items.map((i) => i.name).join(', ')} (${c.items.length} objets)`,
}
