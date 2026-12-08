import { requireHost } from '@/server/auth'
import { handleError, json, readJson } from '@/server/http'
import { listQuestions } from '@/server/atelier'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { loadReference } from '@/data/reference'
import { ImagesUnavailableError, NotEnoughError } from '@/lib/generate/random'
import { copyImageToMedia } from '@/server/copy-image'
import { generateContent, generateOne } from '@/server/generate'
import { GenerateBody } from '@/server/generate-input'

/** Atelier : génère un contenu complet (« Générer ») ou un seul élément (« Changer »), images copiées dans le stockage. */
export async function POST(req: Request) {
  try {
    await requireHost()
    const body = GenerateBody.parse(await readJson(req))
    const deps = { questions: await listQuestions(getSupabaseAdmin()), ref: loadReference(), copy: (url: string) => copyImageToMedia(url), rand: Math.random }
    try {
      if (body.mode === 'generate') return json({ content: await generateContent(body.request, deps) })
      return json({ item: await generateOne(body.request, deps) })
    } catch (e) {
      if (e instanceof NotEnoughError) return json({ error: e.message }, 409)
      if (e instanceof ImagesUnavailableError) return json({ error: e.message }, 503)
      throw e
    }
  } catch (e) {
    return handleError(e)
  }
}
