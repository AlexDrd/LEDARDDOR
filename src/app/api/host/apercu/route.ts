import { requireHost } from '@/server/auth'
import { handleError, json, readJson } from '@/server/http'
import { PreviewRequest, previewGame } from '@/server/preview'

/** Aperçu télé d'une question : partie rejouée en mémoire à partir des actions de l'animateur (rien n'est écrit). */
export async function POST(req: Request) {
  try {
    await requireHost()
    return json(await previewGame(PreviewRequest.parse(await readJson(req))))
  } catch (e) {
    return handleError(e)
  }
}
