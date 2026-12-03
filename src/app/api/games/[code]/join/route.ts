import { z } from 'zod'
import { getDeps } from '@/server/deps'
import { joinGame } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'

const Body = z.object({
  nickname: z.string().min(1).max(40),
  teamId: z.uuid(),
  token: z.string().min(1).max(200).optional(),
})

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    const body = Body.parse(await readJson(req))
    return json(await joinGame(getDeps(), normalizeCode(code), body))
  } catch (e) {
    return handleError(e)
  }
}
