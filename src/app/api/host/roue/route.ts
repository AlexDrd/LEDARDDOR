import { checkWheelConfig } from '@/lib/wheel-config'
import { requireHost } from '@/server/auth'
import { handleError, json, readJson } from '@/server/http'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { saveWheelConfig } from '@/server/wheel'

/** Enregistre les réglages de la roue (cases, textes, points…). */
export async function POST(req: Request) {
  try {
    await requireHost()
    const check = checkWheelConfig(await readJson(req))
    if (!check.ok) return json({ error: check.error }, 400)
    await saveWheelConfig(getSupabaseAdmin(), check.config)
    return json({ ok: true })
  } catch (e) {
    return handleError(e)
  }
}
