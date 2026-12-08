import { requireHost } from '@/server/auth'
import { handleError, json } from '@/server/http'
import { createTheme, listQuestions, listThemes, saveQuestion } from '@/server/atelier'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { loadReference } from '@/data/reference'
import { ImagesUnavailableError, NotEnoughError } from '@/lib/generate/random'
import { copyImageToMedia } from '@/server/copy-image'
import { createDrapeauxPage } from '@/server/generate'

/** Éditeur de quiz : crée une page de 6 drapeaux (6 questions inédites dans le thème « Drapeaux »). */
export async function POST() {
  try {
    await requireHost()
    const db = getSupabaseAdmin()
    try {
      const page = await createDrapeauxPage({
        questions: await listQuestions(db), ref: loadReference(), copy: (url) => copyImageToMedia(url), rand: Math.random,
        db: { listThemes: () => listThemes(db), createTheme: (name) => createTheme(db, name), saveQuestion: (input) => saveQuestion(db, input) },
      })
      return json(page, 201)
    } catch (e) {
      if (e instanceof NotEnoughError) return json({ error: e.message }, 409)
      if (e instanceof ImagesUnavailableError) return json({ error: e.message }, 503)
      throw e
    }
  } catch (e) {
    return handleError(e)
  }
}
