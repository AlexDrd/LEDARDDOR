import { requireHost } from '@/server/auth'
import { getSupabaseAdmin } from '@/server/supabase-admin'
import { handleError, json } from '@/server/http'
import { validateUpload } from '@/server/media'

export async function POST(req: Request) {
  try {
    await requireHost()
    const form = await req.formData().catch(() => null)
    const file = form?.get('file')
    if (!(file instanceof File)) return json({ error: 'Aucun fichier reçu.' }, 400)
    const check = validateUpload(file.type, file.size)
    if (!check.ok) return json({ error: check.error }, 400)
    const path = `${crypto.randomUUID()}.${check.ext}`
    const { error } = await getSupabaseAdmin().storage.from('media').upload(path, file, { contentType: file.type })
    if (error) throw new Error(`upload : ${error.message}`)
    return json({ path }, 201)
  } catch (e) {
    return handleError(e)
  }
}
