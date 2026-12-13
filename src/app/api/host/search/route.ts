import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { handleError, json } from '@/server/http'
import { loadReference } from '@/data/reference'
import { searchReference } from '@/server/generate'
import { SearchQuery } from '@/server/generate-input'
import { listQuestions } from '@/server/atelier'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { bankExclusions } from '@/lib/generate/exclusions'

/** Éditeurs de l'atelier : éléments de la base dont le nom contient la recherche (miniature distante, rien n'est copié), ceux déjà dans la banque marqués. */
export async function GET(req: Request) {
  await connection()
  try {
    await requireHost()
    const params = new URL(req.url).searchParams
    const read = (k: string) => params.get(k) || undefined
    const parsed = SearchQuery.safeParse({
      kind: read('kind'), q: params.get('q') ?? '', pairSet: read('pairSet'), rankingSet: read('rankingSet'), unit: read('unit'),
      questionId: read('questionId'),
    })
    if (!parsed.success) return json({ error: 'Recherche invalide (2 à 100 caractères).' }, 400)
    const { kind, q, questionId, ...scope } = parsed.data
    // Banque actuelle (sans la question qu'on modifie) : pour signaler les éléments déjà utilisés.
    const bank = bankExclusions((await listQuestions(getSupabaseAdmin())).filter((x) => x.id !== questionId))
    return json({ results: searchReference(loadReference(), kind, q, scope, 8, bank) })
  } catch (e) {
    return handleError(e)
  }
}
