import { requireHost } from '@/server/auth'
import { listQuizzes } from '@/server/atelier'
import { handleError, json } from '@/server/http'
import { getSupabaseAdmin } from '@/server/supabase-admin'

/** Les quiz de l'atelier (id, titre), pour en lancer un depuis la télécommande. */
export async function GET() {
  try {
    await requireHost()
    return json({ quizzes: await listQuizzes(getSupabaseAdmin()) })
  } catch (e) {
    return handleError(e)
  }
}
