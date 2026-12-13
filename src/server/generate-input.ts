import { z } from 'zod'
import { PEOPLE_CATEGORIES } from '@/data/reference/types'
import { CALC_LEVEL_IDS } from '@/lib/generate/calculs'
import { PAIR_SET_IDS, RANKING_SET_IDS } from '@/lib/generate/sets'
import type { GenerateRequest, ReplaceRequest, ReserveRequest } from './generate'

const categories = z.union([z.literal('all'), z.array(z.enum(PEOPLE_CATEGORIES)).min(1).max(PEOPLE_CATEGORIES.length)])
const rankingSet = z.enum(RANKING_SET_IDS)
const pairSet = z.enum(PAIR_SET_IDS)
const names = z.array(z.string().max(120)).max(60)
const pickName = z.string().trim().min(1).max(120).optional()
const unit = z.string().trim().max(20).optional()

const generate: z.ZodType<GenerateRequest> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('visages'), categories, count: z.number().int().min(4).max(30).optional() }),
  z.object({ kind: z.literal('orthographe'), count: z.number().int().min(5).max(60).optional() }),
  z.object({ kind: z.literal('calcul'), levels: z.array(z.enum(CALC_LEVEL_IDS)).max(CALC_LEVEL_IDS.length).optional(), count: z.number().int().min(5).max(60).optional() }),
  z.object({ kind: z.literal('classement'), set: rankingSet, count: z.number().int().min(4).max(10).optional(), spread: z.enum(['surprise', 'serre', 'large']).optional() }),
  z.object({ kind: z.literal('comparaison'), set: pairSet, count: z.number().int().min(1).max(10).optional() }),
  z.object({ kind: z.literal('juste-prix'), count: z.number().int().min(1).max(6).optional() }),
])

const replace: z.ZodType<ReplaceRequest> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('raciste'), current: names, pick: pickName }),
  z.object({ kind: z.literal('drapeau'), current: z.array(z.string().regex(/^[a-z]{2}$/)).max(10) }),
  z.object({ kind: z.literal('juste-prix'), current: names, pick: z.string().trim().min(1).max(120).optional() }),
  z.object({ kind: z.literal('visages'), categories, current: names, replace: z.string().max(120).optional(), pick: pickName }),
  z.object({ kind: z.literal('orthographe'), current: names, index: z.number().int().min(0).max(59), pick: pickName }),
  z.object({
    kind: z.literal('classement'), set: rankingSet.optional(), unit, index: z.number().int().min(0).max(9),
    current: z.array(z.object({ name: z.string().max(120), value: z.number().finite() })).max(10),
  }),
  z.object({ kind: z.literal('comparaison'), set: pairSet.optional(), unit, current: names }),
  z.object({ kind: z.literal('mesure'), pick: z.string().trim().min(1).max(120), outside: z.boolean().optional(), pairSet: pairSet.optional(), rankingSet: rankingSet.optional(), unit }),
])

/** Corps de POST /api/host/generate. */
export const GenerateBody = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('generate'), request: generate }),
  z.object({ mode: z.literal('replace'), request: replace }),
])

const reserve: z.ZodType<ReserveRequest> = z.union([
  z.object({ kind: z.literal('drapeaux') }),
  z.object({ kind: z.literal('raciste') }),
  generate,
])

/** Au plus 20 questions par clic : un classement copie 8 images, 20 classements prennent déjà une bonne minute. */
export const RESERVE_MAX = 20

/** Corps de POST /api/host/generate/reserve. */
export const ReserveBody = z.object({
  themeId: z.string().uuid(),
  count: z.number().int().min(1).max(RESERVE_MAX),
  request: reserve,
})

/** Paramètres de GET /api/host/search : recherche par nom dans la base (pour une mesure : jeu d'origine ou unité). */
export const SearchQuery = z.object({
  kind: z.enum(['mesure', 'visage', 'mot', 'pongiste', 'prix']),
  q: z.string().trim().min(2).max(100),
  pairSet: pairSet.optional(),
  rankingSet: rankingSet.optional(),
  unit,
  /** Question en cours de modification : ses propres éléments ne comptent pas comme « déjà utilisés ». */
  questionId: z.string().uuid().optional(),
})
