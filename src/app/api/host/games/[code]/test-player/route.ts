import { z } from 'zod'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { addTestPlayer } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'

const Body = z.object({ nickname: z.string().min(1).max(40) })

/** Simulateur : l'animateur fait entrer un invité de test, même partie lancée. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    await requireHost()
    const { code } = await params
    const body = Body.parse(await readJson(req))
    return json(await addTestPlayer(getDeps(), normalizeCode(code), body.nickname))
  } catch (e) {
    return handleError(e)
  }
}
