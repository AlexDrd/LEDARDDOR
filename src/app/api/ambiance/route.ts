import { connection } from 'next/server'
import { listAmbiance } from '@/server/ambiance'
import { handleError, json } from '@/server/http'
import { getSupabaseAdmin } from '@/server/supabase-admin'

/** Public (télé et téléphones) : sons et images remplacés par l'organisateur, avec la date de chaque fichier. */
export async function GET() {
  await connection() // à chaque requête, jamais prérendu (hors du try : l'arrêt du prérendu ne doit pas être intercepté)
  try {
    return json(await listAmbiance(getSupabaseAdmin()))
  } catch (e) {
    return handleError(e)
  }
}
