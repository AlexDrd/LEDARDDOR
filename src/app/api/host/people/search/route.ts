import { connection } from 'next/server'
import { requireHost } from '@/server/auth'
import { handleError, json } from '@/server/http'
import { searchPeople } from '@/server/people'

export async function GET(req: Request) {
  await connection()
  try {
    await requireHost()
    const q = (new URL(req.url).searchParams.get('q') ?? '').trim()
    if (q.length < 2 || q.length > 100) return json({ error: 'Recherche invalide (2 à 100 caractères).' }, 400)
    try {
      return json({ results: await searchPeople(q) })
    } catch (e) {
      console.error(e)
      return json({ error: 'Recherche Wikipédia indisponible. Tape le nom à la main.' }, 502)
    }
  } catch (e) {
    return handleError(e)
  }
}
