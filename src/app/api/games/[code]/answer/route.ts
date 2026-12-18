import { z } from 'zod'
import { getDeps } from '@/server/deps'
import { submitAnswer } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'

const Body = z.object({ token: z.string().min(1).max(200), text: z.string().min(1).max(200), n: z.number().int().min(0).max(1000).optional() })

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    const { token, text, n } = Body.parse(await readJson(req))
    return json({ result: await submitAnswer(getDeps(), normalizeCode(code), token, text, n) })
  } catch (e) {
    return handleError(e)
  }
}
