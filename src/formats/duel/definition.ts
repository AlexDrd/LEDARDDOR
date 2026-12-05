import { z } from 'zod'
import type { FormatDef } from '../types'

export type DuelContent =
  | { variant: 'orthographe'; lives: number; words: string[]; note?: string }
  | { variant: 'calcul'; lives: number; calcs: { q: string; a: string }[]; note?: string }
  | { variant: 'visages'; lives: number; faces: { name: string; image: string }[]; seconds: number; note?: string }

const text = z.string().trim().min(1).max(60)
const nonEmpty = z.string().trim().min(1)
const lives = z.number().int().min(1).max(5)
const note = z.string().optional()

const schema: z.ZodType<DuelContent> = z.discriminatedUnion('variant', [
  z.object({ variant: z.literal('orthographe'), lives, words: z.array(text).min(1).max(60), note }),
  z.object({
    variant: z.literal('calcul'), lives, note,
    calcs: z.array(z.object({ q: text, a: text })).min(1).max(60),
  }),
  z.object({
    variant: z.literal('visages'), lives, note,
    faces: z.array(z.object({ name: nonEmpty, image: nonEmpty })).min(4).max(30),
    seconds: z.number().int().min(10).max(120),
  }),
])

function count(c: DuelContent): number {
  return c.variant === 'orthographe' ? c.words.length : c.variant === 'calcul' ? c.calcs.length : c.faces.length
}

export const duel: FormatDef<DuelContent> = {
  id: 'duel',
  label: 'Duel',
  schema,
  steps: (c) => (c.variant === 'visages' ? 4 : 3),
  duel: {
    playStep: (c) => (c.variant === 'visages' ? 2 : 1),
    resultStep: (c) => (c.variant === 'visages' ? 3 : 2),
    lives: (c) => c.lives,
    kind: (c) => (c.variant === 'visages' ? 'faces' : 'list'),
    itemCount: count,
    reveal(c, i) {
      if (c.variant === 'orthographe') return { text: c.words[i] }
      if (c.variant === 'calcul') return { text: `${c.calcs[i].q} = ${c.calcs[i].a}` }
      return { text: c.faces[i].name, image: c.faces[i].image }
    },
    prompt(c, i) {
      if (c.variant === 'orthographe') return c.words[i]
      if (c.variant === 'calcul') return `${c.calcs[i].q} → ${c.calcs[i].a}`
      return c.faces[i].name
    },
  },
  // Allow-list explicite : jamais de mot, de calcul ni de nom de visage avant son jugement.
  publicView(c, step) {
    const view: Record<string, unknown> = { variant: c.variant, lives: c.lives, count: count(c) }
    if (c.variant !== 'visages') return view
    view.seconds = c.seconds
    if (step === 1) view.faces = c.faces.map((f) => ({ image: f.image }))
    if (step >= 3) view.faces = c.faces.map((f) => ({ image: f.image, name: f.name }))
    return view
  },
  hostView(c, step) {
    // Pendant le duel, la liste complète noierait le panneau de jugement : aperçu à l'étape 0 seulement.
    const playStep = c.variant === 'visages' ? 2 : 1
    if (step !== undefined && step >= playStep) return { answer: '', notes: c.note?.trim() ?? '' }
    const lines = c.variant === 'orthographe' ? c.words
      : c.variant === 'calcul' ? c.calcs.map((x) => `${x.q} = ${x.a}`)
      : c.faces.map((f) => f.name)
    return { answer: lines.join('\n'), notes: c.note?.trim() ?? '' }
  },
  summary(c) {
    if (c.variant === 'orthographe') return `Orthographe (${c.words.length} mots)`
    if (c.variant === 'calcul') return `Calcul (${c.calcs.length} calculs)`
    return `Visages (${c.faces.length})`
  },
}
