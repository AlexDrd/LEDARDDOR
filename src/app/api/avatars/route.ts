import { connection } from 'next/server'
import { getDeps } from '@/server/deps'
import { listOffered } from '@/server/game-service'
import { handleError, json } from '@/server/http'

/** Public : les emojis proposés aux joueurs qui arrivent. */
export async function GET() {
  await connection() // à chaque requête, jamais prérendu (hors du try : l'arrêt du prérendu ne doit pas être intercepté)
  try {
    return json(await listOffered(getDeps()))
  } catch (e) {
    return handleError(e)
  }
}
