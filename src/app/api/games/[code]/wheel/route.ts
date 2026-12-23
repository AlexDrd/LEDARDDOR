import { z } from 'zod'
import { getDeps } from '@/server/deps'
import { playerWheel } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'

const Body = z.object({ token: z.string().min(1).max(200), spin: z.number().int().min(0).max(100000).default(0), choice: z.enum(['open', 'spin', 'close', 'respin']) })

/** Un joueur fait venir, lance, range ou relance (case Relance) la roue pour son équipe (`spin` : n° de la roue affichée). */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    const { token, spin, choice } = Body.parse(await readJson(req))
    return json({ done: await playerWheel(getDeps(), normalizeCode(code), token, spin, choice) })
  } catch (e) {
    return handleError(e)
  }
}
