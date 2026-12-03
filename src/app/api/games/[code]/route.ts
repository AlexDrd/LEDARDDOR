import { getDeps } from '@/server/deps'
import { getPublicSnapshot } from '@/server/game-service'
import { handleError, json, normalizeCode, type Ctx } from '@/server/http'

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    return json(await getPublicSnapshot(getDeps(), normalizeCode(code)))
  } catch (e) {
    return handleError(e)
  }
}
