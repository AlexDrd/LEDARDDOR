import { z } from 'zod'
import { REACTION_BURST, REACTION_GAP_MS, REACTION_SLOTS } from '@/lib/ambiance'
import { getDeps } from '@/server/deps'
import { sendReaction } from '@/server/game-service'
import { handleError, json, normalizeCode, readJson, type Ctx } from '@/server/http'

const Body = z.object({ token: z.string().min(1).max(200), taps: z.array(z.object({ reaction: z.enum(REACTION_SLOTS), n: z.number().int().min(1).max(REACTION_BURST) })).min(1).max(REACTION_SLOTS.length) })

/** Dernier envoi par jeton : au mieux (une mémoire par instance), le téléphone se retient déjà de lui-même. */
const last = new Map<string, number>()

/** Un joueur envoie ses réactions (appuis groupés) : elles volent sur la télé (`sent: false` : pas le moment, ou trop vite). */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const { code } = await params
    const { token, taps } = Body.parse(await readJson(req))
    const now = Date.now()
    if (now - (last.get(token) ?? 0) < REACTION_GAP_MS / 2) return json({ sent: false })
    if (last.size > 500) last.clear()
    last.set(token, now)
    return json({ sent: await sendReaction(getDeps(), normalizeCode(code), token, taps) })
  } catch (e) {
    return handleError(e)
  }
}
