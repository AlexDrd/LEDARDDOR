import { z } from 'zod'
import type { FormatDef } from '../types'
import { formatDisplayNumber } from '../comparaison/parse-number'

export interface ClassementItem { id: string; name: string; image: string; value: number; source: string; anecdote?: string }
export interface ClassementContent {
  prompt: string
  direction: 'asc' | 'desc'
  unit: string
  seconds: number
  items: ClassementItem[]
  note?: string
}

const nonEmpty = z.string().trim().min(1)
const itemSchema = z.object({
  id: z.string().regex(/^[a-z0-9]{6}$/),
  name: nonEmpty,
  image: nonEmpty,
  value: z.number().finite(),
  source: z.string().regex(/^https?:\/\/\S+$/),
  anecdote: z.string().optional(),
})

const schema: z.ZodType<ClassementContent> = z.object({
  prompt: nonEmpty,
  direction: z.enum(['asc', 'desc']),
  unit: z.string().trim(),
  seconds: z.number().int().min(10).max(180),
  items: z.array(itemSchema).min(4).max(10),
  note: z.string().optional(),
}).refine((c) => new Set(c.items.map((i) => i.id)).size === c.items.length, { message: 'Identifiants en double', path: ['items'] })

/** Éléments dans le bon ordre (tri stable sur la valeur). */
export function correctOrder(c: ClassementContent): ClassementItem[] {
  const sign = c.direction === 'asc' ? 1 : -1
  return [...c.items].sort((a, b) => sign * (a.value - b.value))
}

export function parseOrder(text: string): string[] {
  return text.split(',').map((s) => s.trim())
}

/** Rangs où la valeur de l'élément placé égale celle du bon ordre (les égalités sont interchangeables). */
export function countWellPlaced(order: string[], ranked: { id: string; value: number }[]): number {
  // Un doublon pourrait compter deux fois un élément à égalité : ordre incomplet ou répété = 0.
  if (order.length !== ranked.length || new Set(order).size !== order.length) return 0
  const byId = new Map(ranked.map((r) => [r.id, r.value]))
  let n = 0
  ranked.forEach((r, i) => {
    const v = byId.get(order[i])
    if (v !== undefined && v === r.value) n++
  })
  return n
}

/** Unité d'un classement de dates : écrite dans la consigne, jamais à côté de la valeur (« 1889 », pas « 1889 année »). */
export const YEAR_UNIT = 'année'
/** Unité affichée après une valeur ; rien pour les années. */
export const valueUnit = (unit: string): string => (unit.trim().toLowerCase() === YEAR_UNIT ? '' : unit.trim())
const unitSuffix = (unit: string) => (valueUnit(unit) ? ` ${valueUnit(unit)}` : '')

export const classement: FormatDef<ClassementContent> = {
  id: 'classement',
  label: 'Classement',
  schema,
  steps: (c) => c.items.length + 3,
  team: {
    rounds: () => [{ openStep: 1, revealStep: 2 }],
    seconds: (c) => c.seconds,
    isValid: (c, _i, text) => {
      const order = parseOrder(text)
      const ids = c.items.map((i) => i.id)
      return order.length === ids.length && new Set(order).size === ids.length && order.every((id) => ids.includes(id))
    },
    score: (c, _i, text) => countWellPlaced(parseOrder(text), correctOrder(c)),
    // Bon ordre puis quelques échanges au hasard : des équipes plus ou moins douées.
    sample: (c, _i, rand) => {
      const order = correctOrder(c).map((i) => i.id)
      const swaps = Math.floor(rand() * (order.length + 1))
      for (let k = 0; k < swaps; k++) {
        const a = Math.floor(rand() * order.length)
        const b = Math.floor(rand() * order.length)
        ;[order[a], order[b]] = [order[b], order[a]]
      }
      return order.join(',')
    },
  },
  // Allow-list explicite : ni source, ni note, ni valeur avant la révélation.
  publicView(c, step) {
    const n = c.items.length
    const items = [...c.items]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((i) => ({ id: i.id, name: i.name, image: i.image }))
    const view: Record<string, unknown> = { prompt: c.prompt, unit: c.unit.trim(), items }
    if (step >= 2) {
      const k = Math.min(step - 1, n)
      view.revealed = correctOrder(c).slice(0, k).map((i) => ({
        id: i.id, name: i.name, image: i.image, value: i.value,
        ...(i.anecdote ? { anecdote: i.anecdote } : {}),
      }))
      if (step >= n + 2) view.final = true
    }
    return view
  },
  hostView(c) {
    const ranked = correctOrder(c)
    return {
      answer: ranked
        .map((i, r) => {
          const anecdote = i.anecdote?.trim()
          return `${r + 1}. ${i.name} — ${formatDisplayNumber(i.value)}${unitSuffix(c.unit)}${anecdote ? ` · ${anecdote}` : ''}`
        })
        .join('\n'),
      // Les sources restent dans l'atelier : à l'animateur, seulement la note.
      notes: c.note?.trim() ?? '',
    }
  },
  summary: (c) => `${c.prompt} (${c.items.length} éléments)`,
}
