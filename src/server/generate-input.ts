import { z } from 'zod'
import { PEOPLE_CATEGORIES } from '@/data/reference/types'
import { PAIR_SET_IDS, RANKING_SET_IDS } from '@/lib/generate/sets'
import type { GenerateRequest, ReplaceRequest } from './generate'

const categories = z.union([z.literal('all'), z.array(z.enum(PEOPLE_CATEGORIES)).min(1).max(PEOPLE_CATEGORIES.length)])
const rankingSet = z.enum(RANKING_SET_IDS)
const pairSet = z.enum(PAIR_SET_IDS)
const names = z.array(z.string().max(120)).max(60)

const generate: z.ZodType<GenerateRequest> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('visages'), categories, count: z.number().int().min(4).max(30).optional() }),
  z.object({ kind: z.literal('orthographe'), count: z.number().int().min(5).max(60).optional() }),
  z.object({ kind: z.literal('classement'), set: rankingSet, count: z.number().int().min(4).max(10).optional() }),
  z.object({ kind: z.literal('comparaison'), set: pairSet, count: z.number().int().min(1).max(10).optional() }),
  z.object({ kind: z.literal('juste-prix'), count: z.number().int().min(1).max(6).optional() }),
])

const replace: z.ZodType<ReplaceRequest> = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('juste-prix'), current: names }),
  z.object({ kind: z.literal('visages'), categories, current: names, replace: z.string().max(120).optional() }),
  z.object({ kind: z.literal('orthographe'), current: names, index: z.number().int().min(0).max(59) }),
  z.object({
    kind: z.literal('classement'), set: rankingSet, index: z.number().int().min(0).max(9),
    current: z.array(z.object({ name: z.string().max(120), value: z.number().finite() })).max(10),
  }),
  z.object({ kind: z.literal('comparaison'), set: pairSet, current: names }),
])

/** Corps de POST /api/host/generate. */
export const GenerateBody = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('generate'), request: generate }),
  z.object({ mode: z.literal('replace'), request: replace }),
])
