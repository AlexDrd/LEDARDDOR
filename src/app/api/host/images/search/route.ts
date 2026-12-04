import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { handleError, json } from '@/server/http'
import { searchWikimedia } from '@/server/wikimedia'

export async function GET(req: Request) {
  await connection()
  try {
    await requireHost()
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim()
    if (!q || q.length > 100) return json({ error: 'Recherche invalide (1 à 100 caractères).' }, 400)
    try {
      return json({ results: await searchWikimedia(q) })
    } catch (e) {
      console.error(e)
      return json({ error: 'Recherche Wikimedia indisponible. Colle une image à la place.' }, 502)
    }
  } catch (e) {
    return handleError(e)
  }
}
