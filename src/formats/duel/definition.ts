import { z } from 'zod'
import { sameNumber } from '@/lib/matching'
import type { FormatDef } from '../types'

export type DuelContent =
  /** `defs[i]` : définition courte (facultative) de `words[i]`, pour l'animateur. */
  | { variant: 'orthographe'; lives: number; words: string[]; defs?: string[]; note?: string }
  | { variant: 'calcul'; lives: number; calcs: { q: string; a: string }[]; note?: string }
  | { variant: 'visages'; lives: number; faces: { name: string; image: string }[]; seconds: number; note?: string }

const text = z.string().trim().min(1).max(60)
const nonEmpty = z.string().trim().min(1)
const lives = z.number().int().min(1).max(5)
const note = z.string().optional()

const schema: z.ZodType<DuelContent> = z.discriminatedUnion('variant', [
  z.object({ variant: z.literal('orthographe'), lives, words: z.array(text).min(1).max(60), defs: z.array(z.string().trim().max(200)).max(60).optional(), note }),
  z.object({
    // Calcul : `lives` n'est plus lu (BO7 fixe : 4 bonnes réponses pour gagner), gardé pour les questions existantes.
    variant: z.literal('calcul'), lives: z.number().int().min(1).max(10), note,
    calcs: z.array(z.object({ q: text, a: text })).min(1).max(60),
  }),
  z.object({
    variant: z.literal('visages'), lives, note,
    faces: z.array(z.object({ name: nonEmpty, image: nonEmpty })).min(4).max(30),
    seconds: z.number().int().min(10).max(120),
  }),
])

/**
 * Visages : une seule vie, la première équipe qui se trompe (ou sèche) a perdu.
 * Calcul mental : toujours un BO7, la première équipe à 4 bonnes réponses gagne (le `lives` enregistré est ignoré).
 */
const livesOf = (c: DuelContent): number => (c.variant === 'visages' ? 1 : c.variant === 'calcul' ? CALC_TARGET : c.lives)
const byName = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base' })

/** Calcul mental par défaut : un BO7, 7 calculs et la première équipe à 4 bonnes réponses gagne. */
export const CALC_COUNT = 7
export const CALC_TARGET = 4

/** Secondes du chrono que l'animateur peut lancer quand une équipe tarde à répondre. */
export const DUEL_TIMER_SECONDS = 10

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
    lives: livesOf,
    // Calcul mental : course, la première équipe à `lives` bonnes réponses gagne.
    kind: (c) => (c.variant === 'visages' ? 'faces' : c.variant === 'calcul' ? 'race' : 'list'),
    itemCount: count,
    reveal(c, i) {
      if (c.variant === 'orthographe') return { text: c.words[i] }
      if (c.variant === 'calcul') return { text: `${c.calcs[i].q} = ${c.calcs[i].a}` }
      return { text: c.faces[i].name, image: c.faces[i].image }
    },
    ask: (c, i) => (c.variant === 'calcul' ? c.calcs[i].q : ''),
    accepts: (c, i, text) => c.variant === 'calcul' && sameNumber(text, c.calcs[i].a),
    hint: (c, i) => (c.variant === 'orthographe' ? c.defs?.[i]?.trim() || undefined : undefined),
    prompt(c, i) {
      if (c.variant === 'orthographe') return c.words[i]
      if (c.variant === 'calcul') return `${c.calcs[i].q} → ${c.calcs[i].a}`
      return c.faces[i].name
    },
  },
  // Allow-list explicite : jamais de mot, de calcul ni de nom de visage avant son jugement.
  publicView(c, step) {
    const view: Record<string, unknown> = { variant: c.variant, lives: livesOf(c), count: count(c) }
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
      : c.faces.map((f) => f.name).sort(byName)
    return { answer: lines.join('\n'), notes: c.note?.trim() ?? '' }
  },
  summary(c) {
    if (c.variant === 'orthographe') return `Orthographe (${c.words.length} mots)`
    if (c.variant === 'calcul') return `Calcul (${c.calcs.length} calculs)`
    return `Visages (${c.faces.length})`
  },
}
