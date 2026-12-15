import { connection } from 'next/server'
import { getDeps } from '@/server/deps'
import { handleError, json } from '@/server/http'
import { latestCode } from '@/server/lobby'

/**
 * Public (page /tv) : code de la soirée ouverte la plus récente, ou null.
 * L'écran /ecran/CODE est déjà public ; rejoindre reste réservé au salon.
 */
export async function GET() {
  await connection() // à chaque requête, jamais prérendu (hors du try : l'arrêt du prérendu ne doit pas être intercepté)
  try {
    return json({ code: latestCode(await getDeps().store.listActiveGames()) })
  } catch (e) {
    return handleError(e)
  }
}
