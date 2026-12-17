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
import { drawAny, drawQuestions } from '@/server/draw'

/** `format: 'any'` : « + 1 au hasard », un jeu tiré au sort (la taille de la pioche suit le jeu). */
const DrawBody = z.object({
  format: z.union([z.enum(FORMAT_IDS as [FormatId, ...FormatId[]]), z.literal('any')]),
  count: z.number().int().min(1).max(6).default(1),
  themeId: z.string().uuid().optional(),
  quizId: z.string().uuid(),
  exclude: z.array(z.string().uuid()).max(500),
  /** ↻ : la question remplacée (un drapeau est remplacé par un drapeau du même niveau). */
  like: z.string().uuid().optional(),
})

/** Éditeur de quiz : « Piocher » (ou « ↻ » sur une question), des questions jamais utilisées, au hasard. */
export async function POST(req: Request) {
  try {
    await requireHost()
    const body = DrawBody.parse(await readJson(req))
    const db = getSupabaseAdmin()
    const [questions, usage] = await Promise.all([listQuestions(db), questionUsage(db)])
    try {
      const deps = {
        questions, usage, ref: loadReference(), copy: (url: string) => copyImageToMedia(url), rand: Math.random,
        db: {
          listThemes: () => listThemes(db), createTheme: (name: string) => createTheme(db, name),
          saveQuestion: (input: Parameters<typeof saveQuestion>[1]) => saveQuestion(db, input),
        },
      }
      const { format, ...request } = body
      const { questions: drawn, missing } = format === 'any'
        ? await drawAny(request, deps)
        : await drawQuestions({ ...request, format }, deps)
      const themeName = new Map((await listThemes(db)).map((t) => [t.id, t.name]))
      const choices = drawn.map((q) => ({ id: q.id, theme: themeName.get(q.themeId) ?? '—', label: questionLabel(q), format: q.format, points: q.points, usedIn: [] }))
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
