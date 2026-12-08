import { z } from 'zod'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { startNextGame } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'

const Body = z.object({ quizId: z.uuid() })

/** Partie terminée : lance un autre quiz avec les mêmes équipes et joueurs ; la télé et les téléphones suivent. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    await requireHost()
    const { code } = await params
    const { quizId } = Body.parse(await readJson(req))
    return json(await startNextGame(getDeps(), normalizeCode(code), quizId), 201)
  } catch (e) {
    return handleError(e)
  }
}
