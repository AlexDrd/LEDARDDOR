import { z } from 'zod'
import type { FormatDef } from '../types'

/** Zone montrée pendant le vote, en % de la photo entière. */
export interface CropArea { x: number; y: number; w: number; h: number }

export type Choice = 'A' | 'B'
export const CHOICES: Record<Choice, string> = { A: 'CrossFit', B: 'Gang bang' }
export const DEFAULT_SECONDS = 10
/** Photos proposées dans une nouvelle question, et maximum. */
export const DEFAULT_PHOTOS = 6
export const MAX_PHOTOS = 10

/** Zoom abîmé exprès (trop net à côté des autres, il se remarque) ; absente : qualité d'origine. */
export type Quality = 'moyenne' | 'basse'

export interface CrossfitPhoto {
  /** Photo entière : envoyée aux écrans seulement à la révélation. */
  photo: string
  /** Largeur / hauteur de la photo entière. */
  ratio: number
  crop: CropArea
  /** Le morceau zoomé, dans son propre fichier : la photo entière ne peut pas être devinée pendant le vote. */
  zoom: string
  /** Qualité du zoom seulement : la révélation montre toujours `photo`, intacte. */
  quality?: Quality
  answer: Choice
  /** Petite chute affichée avec la réponse. */
  caption?: string
}

/** Des photos zoomées qui s'enchaînent : CrossFit ou gang bang ? Pour chacune on vote, puis elle se dézoome en entier. */
export interface CrossfitContent {
  photos: CrossfitPhoto[]
  /** Temps pour voter sur chaque photo. */
  seconds: number
  note?: string
}

const nonEmpty = z.string().trim().min(1)
const pct = z.number().min(0).max(100)
const side = z.number().min(2).max(100)

export const cropSchema: z.ZodType<CropArea> = z.object({ x: pct, y: pct, w: side, h: side })
  .refine((c) => c.x + c.w <= 100.02 && c.y + c.h <= 100.02, { message: 'zone hors de la photo' })

const photoSchema: z.ZodType<CrossfitPhoto> = z.object({
  photo: nonEmpty,
  ratio: z.number().min(0.1).max(10),
  crop: cropSchema,
  zoom: nonEmpty,
  quality: z.enum(['moyenne', 'basse']).optional(),
  answer: z.enum(['A', 'B']),
  caption: z.string().max(200).optional(),
})

const schema: z.ZodType<CrossfitContent> = z.object({
  photos: z.array(photoSchema).min(1).max(MAX_PHOTOS),
  seconds: z.number().int().min(5).max(120),
  note: z.string().optional(),
})

/** Photo à l'écran à l'étape `step` : deux étapes par photo (vote, révélation). */
const indexAt = (c: CrossfitContent, step = 0) => Math.min(Math.floor(Math.max(0, step) / 2), c.photos.length - 1)

export const crossfit: FormatDef<CrossfitContent> = {
  id: 'crossfit',
  label: 'CROSSFIT OU GANG BANG ?',
  schema,
  steps: (c) => 2 * c.photos.length,
  team: {
    rounds: (c) => c.photos.map((_, i) => ({ openStep: 2 * i, revealStep: 2 * i + 1 })),
    seconds: (c) => c.seconds,
    autoReveal: true,
    // Le temps de voir la photo se dézoomer et les votes.
    allWrongFxMs: 4000,
    isValid: (_c, _i, text) => text === 'A' || text === 'B',
    score: (c, i, text) => (text === c.photos[i].answer ? 1 : 0),
    sample: (_c, _i, rand) => (rand() < 0.5 ? 'A' : 'B'),
  },
  // Allow-list explicite par étape : ne jamais étaler `content` (ni photo entière, ni réponse avant la révélation).
  publicView(c, step) {
    const i = indexAt(c, step)
    const p = c.photos[i]
    const view: Record<string, unknown> = {
      a: { name: CHOICES.A }, b: { name: CHOICES.B }, photoIndex: i, photoCount: c.photos.length,
      zoom: p.zoom, zoomRatio: (p.ratio * p.crop.w) / p.crop.h,
    }
    if (step % 2 === 0) return view
    Object.assign(view, { photo: p.photo, ratio: p.ratio, crop: { x: p.crop.x, y: p.crop.y, w: p.crop.w, h: p.crop.h }, winner: p.answer })
    if (p.caption?.trim()) view.caption = p.caption
    return view
  },
  // Télécommande : seulement la photo en cours.
  hostView(c, step) {
    const i = indexAt(c, step)
    const p = c.photos[i]
    return {
      answer: `${c.photos.length > 1 ? `Photo ${i + 1}/${c.photos.length} : ` : ''}${CHOICES[p.answer]}`,
      notes: [p.caption, c.note].filter((s) => s?.trim()).join(' — '),
    }
  },
  summary: (c) => c.photos.length === 1
    ? `${CHOICES[c.photos[0].answer]}${c.photos[0].caption?.trim() ? ` (${c.photos[0].caption.trim()})` : ''}`
    : `${c.photos.length} photos (${c.photos.map((p) => CHOICES[p.answer]).join(', ')})`,
}
