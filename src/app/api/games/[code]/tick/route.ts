import { getDeps } from '@/server/deps'
import { tickGame } from '@/server/game-service'
import { handleError, json, normalizeCode, type Ctx } from '@/server/http'

export async function POST(_req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    return json({ advanced: await tickGame(getDeps(), normalizeCode(code)) })
  } catch (e) {
    return handleError(e)
  }
}
