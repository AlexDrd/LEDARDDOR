import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { getHostSnapshot } from '@/server/game-service'
import { handleError, json, normalizeCode, type Ctx } from '@/server/http'

export async function GET(_req: Request, { params }: Ctx) {
  try {
    await requireHost()
    const { code } = await params
    return json(await getHostSnapshot(getDeps(), normalizeCode(code)))
  } catch (e) {
    return handleError(e)
  }
}
