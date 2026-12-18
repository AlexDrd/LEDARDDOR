import { ambiancePath, parseSlot } from '@/lib/ambiance'
import { checkAmbianceUpload } from '@/server/ambiance'
import { requireHost } from '@/server/auth'
import { handleError, json } from '@/server/http'
import { getSupabaseAdmin } from '@/server/supabase-admin'

/** Remplace le son (ou le singe) d'un emplacement. */
export async function POST(req: Request) {
  try {
    await requireHost()
    const form = await req.formData().catch(() => null)
    const slot = parseSlot(form?.get('slot'))
    const file = form?.get('file')
    if (!slot) return json({ error: 'Emplacement inconnu.' }, 400)
    if (!(file instanceof File)) return json({ error: 'Aucun fichier reçu.' }, 400)
    const check = checkAmbianceUpload(slot, file.type, file.size)
    if (!check.ok) return json({ error: check.error }, 400)
    const { error } = await getSupabaseAdmin().storage.from('media')
      .upload(ambiancePath(slot), file, { contentType: file.type, upsert: true, cacheControl: '60' })
    if (error) throw new Error(`ambiance : ${error.message}`)
    return json({ ok: true }, 201)
  } catch (e) {
    return handleError(e)
  }
}

/** Remet la version d'origine. */
export async function DELETE(req: Request) {
  try {
    await requireHost()
    const slot = parseSlot(new URL(req.url).searchParams.get('slot'))
    if (!slot) return json({ error: 'Emplacement inconnu.' }, 400)
    const { error } = await getSupabaseAdmin().storage.from('media').remove([ambiancePath(slot)])
    if (error) throw new Error(`ambiance : ${error.message}`)
    return json({ ok: true })
  } catch (e) {
    return handleError(e)
  }
}
