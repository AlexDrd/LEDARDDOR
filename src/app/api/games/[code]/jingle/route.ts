import { getDeps } from '@/server/deps'
import { setTeamJingle } from '@/server/game-service'
import { handleError, json, normalizeCode, type Ctx } from '@/server/http'

/** Un joueur enregistre (ou remplace) le cri de son équipe. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    const form = await req.formData().catch(() => null)
    const token = form?.get('token')
    const file = form?.get('file')
    if (typeof token !== 'string' || token === '' || token.length > 200 || !(file instanceof File)) return json({ error: 'Requête invalide' }, 400)
    await setTeamJingle(getDeps(), normalizeCode(code), token, await file.arrayBuffer())
    return json({ ok: true }, 201)
  } catch (e) {
    return handleError(e)
  }
}
