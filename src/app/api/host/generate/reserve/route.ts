import { requireHost } from '@/server/auth'
import { handleError, json, readJson } from '@/server/http'
import { createTheme, getTheme, listQuestions, listThemes, saveQuestion } from '@/server/atelier'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { loadReference } from '@/data/reference'
import { ImagesUnavailableError, NotEnoughError } from '@/lib/generate/random'
import { copyImageToMedia } from '@/server/copy-image'
import { fillReserve } from '@/server/generate'
import { ReserveBody } from '@/server/generate-input'

/** Page d'un thème : « Remplir la réserve », plusieurs questions inédites créées et enregistrées d'un coup. */
export async function POST(req: Request) {
  try {
    await requireHost()
    const body = ReserveBody.parse(await readJson(req))
    const db = getSupabaseAdmin()
    if (!(await getTheme(db, body.themeId))) return json({ error: 'Thème introuvable.' }, 404)
    try {
      const { created, stopped } = await fillReserve(body, {
        questions: await listQuestions(db), ref: loadReference(), copy: (url) => copyImageToMedia(url), rand: Math.random,
        db: { listThemes: () => listThemes(db), createTheme: (name) => createTheme(db, name), saveQuestion: (input) => saveQuestion(db, input) },
      })
      return json({ created, ...(stopped ? { stopped } : {}) }, 201)
    } catch (e) {
      if (e instanceof NotEnoughError) return json({ error: e.message }, 409)
      if (e instanceof ImagesUnavailableError) return json({ error: e.message }, 503)
      throw e
    }
  } catch (e) {
    return handleError(e)
  }
}
