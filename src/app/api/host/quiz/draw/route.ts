import { z } from 'zod'
import { requireHost } from '@/server/auth'
import { handleError, json, readJson } from '@/server/http'
import { createTheme, listQuestions, listThemes, questionUsage, saveQuestion } from '@/server/atelier'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { loadReference } from '@/data/reference'
import { FORMAT_IDS, questionLabel } from '@/formats/registry'
import type { FormatId } from '@/formats/types'
import { ImagesUnavailableError, NotEnoughError } from '@/lib/generate/random'
import { copyImageToMedia } from '@/server/copy-image'
import { drawQuestions } from '@/server/draw'

const DrawBody = z.object({
  format: z.enum(FORMAT_IDS as [FormatId, ...FormatId[]]),
  count: z.number().int().min(1).max(6),
  themeId: z.string().uuid().optional(),
  quizId: z.string().uuid(),
  exclude: z.array(z.string().uuid()).max(500),
})

/** Éditeur de quiz : « Piocher » (ou « ↻ » sur une question), des questions jamais utilisées, au hasard. */
export async function POST(req: Request) {
  try {
    await requireHost()
    const body = DrawBody.parse(await readJson(req))
    const db = getSupabaseAdmin()
    const [questions, usage] = await Promise.all([listQuestions(db), questionUsage(db)])
    try {
      const { questions: drawn, missing } = await drawQuestions(body, {
        questions, usage, ref: loadReference(), copy: (url) => copyImageToMedia(url), rand: Math.random,
        db: { listThemes: () => listThemes(db), createTheme: (name) => createTheme(db, name), saveQuestion: (input) => saveQuestion(db, input) },
      })
      const themeName = new Map((await listThemes(db)).map((t) => [t.id, t.name]))
      const choices = drawn.map((q) => ({ id: q.id, theme: themeName.get(q.themeId) ?? '—', label: questionLabel(q), format: q.format, usedIn: [] }))
      return json({ choices, missing })
    } catch (e) {
      if (e instanceof NotEnoughError) return json({ error: e.message }, 409)
      if (e instanceof ImagesUnavailableError) return json({ error: e.message }, 503)
      throw e
    }
  } catch (e) {
    return handleError(e)
  }
}
