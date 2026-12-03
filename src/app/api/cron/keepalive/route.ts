import { getSupabaseAdmin } from '@/server/supabase-admin'
import { json } from '@/server/http'

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return json({ error: 'Non autorisé' }, 401)
  }
  const { error } = await getSupabaseAdmin().from('games').select('id').limit(1)
  if (error) return json({ error: 'Base indisponible' }, 500)
  return json({ ok: true })
}
