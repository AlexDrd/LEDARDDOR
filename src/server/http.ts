import { ZodError } from 'zod'
import { HostOnlyError } from './auth'
import { GameStartedError, NotFoundError, ValidationError } from './game-service'

export type Ctx = { params: Promise<{ code: string }> }

export const json = (body: unknown, status = 200) => Response.json(body, { status })

/** Traduit les erreurs métier en réponses HTTP (jamais de fuite de détails internes). */
export function handleError(e: unknown): Response {
  if (e instanceof NotFoundError) return json({ error: e.message }, 404)
  if (e instanceof HostOnlyError) return json({ error: e.message }, 401)
  if (e instanceof ZodError) return json({ error: 'Requête invalide', issues: e.issues }, 400)
  if (e instanceof ValidationError) return json({ error: e.message }, 400)
  if (e instanceof GameStartedError) return json({ error: e.message }, 409)
  console.error(e)
  return json({ error: 'Erreur interne' }, 500)
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    return {}
  }
}

export const normalizeCode = (code: string) => code.trim().toUpperCase()
