import type { SupabaseClient } from '@supabase/supabase-js'
import { isSoundSlot, parseSlot, type AmbianceSlot, type AmbianceVersions } from '@/lib/ambiance'
import { MAX_UPLOAD_BYTES, validateUpload } from './media'

/** Un son arrive toujours en WAV (converti par la page) ; le singe et les cases de la roue sont des images ordinaires. */
export function checkAmbianceUpload(slot: AmbianceSlot, type: string, size: number): { ok: true } | { ok: false; error: string } {
  if (!isSoundSlot(slot)) {
    const r = validateUpload(type, size)
    return r.ok ? { ok: true } : r
  }
  if (type !== 'audio/wav') return { ok: false, error: 'Son attendu en WAV.' }
  if (size <= 0) return { ok: false, error: 'Fichier vide.' }
  if (size > MAX_UPLOAD_BYTES) return { ok: false, error: 'Son trop long.' }
  return { ok: true }
}

/** Emplacements remplacés par l'organisateur, avec la date de leur fichier. */
export async function listAmbiance(db: SupabaseClient): Promise<AmbianceVersions> {
  const { data, error } = await db.storage.from('media').list('ambiance', { limit: 1000 })
  if (error) throw new Error(`ambiance : ${error.message}`)
  const out: AmbianceVersions = {}
  for (const f of data ?? []) {
    const slot = parseSlot(f.name)
    if (slot) out[slot] = Date.parse(f.updated_at ?? '') || 1
  }
  return out
}
