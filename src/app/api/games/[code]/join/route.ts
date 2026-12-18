import { cookies } from 'next/headers'
import { z } from 'zod'
import { PSEUDO_COOKIE, PSEUDO_COOKIE_DAYS } from '@/lib/pseudo-cookie'
import { getDeps } from '@/server/deps'
import { joinGame } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'

const Body = z.object({
  nickname: z.string().min(1).max(40),
  // Ignoré : c'est l'animateur qui place les joueurs (accepté pour les clients d'une version précédente).
  teamId: z.uuid().optional(),
  token: z.string().min(1).max(200).optional(),
  /** Garder le pseudo sur ce téléphone pour la prochaine soirée (jamais depuis le simulateur). */
  remember: z.boolean().optional(),
})

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    const body = Body.parse(await readJson(req))
    const joined = await joinGame(getDeps(), normalizeCode(code), { nickname: body.nickname, token: body.token })
    if (body.remember) {
      ;(await cookies()).set(PSEUDO_COOKIE, body.nickname.trim(), {
        httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: PSEUDO_COOKIE_DAYS * 24 * 3600,
      })
    }
    return json(joined)
  } catch (e) {
    return handleError(e)
  }
}
