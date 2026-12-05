import { z } from 'zod'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { createGame } from '@/server/game-service'
import { handleError, json, readJson } from '@/server/http'
import { HEX_COLOR } from '@/lib/team-colors'

const Body = z.object({
  quizId: z.uuid(),
  teams: z.array(z.object({ name: z.string().min(1).max(30), color: z.string().regex(HEX_COLOR) })).min(2).max(4),
})

export async function GET() {
  try {
    await requireHost()
    const games = await getDeps().store.listActiveGames()
    return json({ games: games.map((g) => ({ code: g.code, phase: g.state.phase, version: g.version })) })
  } catch (e) {
    return handleError(e)
  }
}

export async function POST(req: Request) {
  try {
    await requireHost()
    return json(await createGame(getDeps(), Body.parse(await readJson(req))), 201)
  } catch (e) {
    return handleError(e)
  }
}
