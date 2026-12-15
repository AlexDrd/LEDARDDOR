import { z } from 'zod'
import { requireHost } from '@/server/auth'
import { handleError, json, readJson } from '@/server/http'
import { listQuestions } from '@/server/atelier'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { loadReference } from '@/data/reference'
import { bankExclusions } from '@/lib/generate/exclusions'
import { pickSwapPairs, SWAP_CATEGORIES } from '@/lib/generate/swap-pairs'

const Body = z.object({
  categories: z.union([z.literal('all'), z.array(z.enum(SWAP_CATEGORIES)).min(1)]),
  /** Question qu'on modifie : ses deux personnes ne comptent pas comme « déjà utilisées ». */
  questionId: z.string().uuid().optional(),
})

/** Swap Face : des duos de célébrités à proposer (rien n'est copié ni enregistré ; les photos restent distantes). */
export async function POST(req: Request) {
  try {
    await requireHost()
    const body = Body.parse(await readJson(req))
    const bank = bankExclusions((await listQuestions(getSupabaseAdmin())).filter((q) => q.id !== body.questionId))
    const pairs = pickSwapPairs(loadReference().people, { categories: body.categories, exclude: bank.swaps }, Math.random)
    return json({ pairs })
  } catch (e) {
    return handleError(e)
  }
}
