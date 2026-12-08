import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { simulateTeamAnswers, simulateTurnGuess } from '@/server/game-service'
import { handleError, json, normalizeCode, type Ctx } from '@/server/http'

/** Test : les équipes qui n'ont pas voté répondent au hasard ; au Juste Prix, l'équipe qui a la main propose un prix. */
export async function POST(_req: Request, { params }: Ctx) {
  try {
    await requireHost()
    const { code } = await params
    const d = getDeps()
    const c = normalizeCode(code)
    const g = await d.store.getGameByCode(c)
    if (g?.state.round?.turn) return json({ result: await simulateTurnGuess(d, c) })
    return json({ added: await simulateTeamAnswers(d, c) })
  } catch (e) {
    return handleError(e)
  }
}
