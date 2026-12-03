import { getDeps } from '@/server/deps'
import { getPlayerSnapshot } from '@/server/game-service'
import { handleError, json, normalizeCode, type Ctx } from '@/server/http'

export async function GET(req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    const token = req.headers.get('x-player-token')
    if (!token) return json({ error: 'Jeton manquant' }, 400)
    return json(await getPlayerSnapshot(getDeps(), normalizeCode(code), token))
  } catch (e) {
    return handleError(e)
  }
}
