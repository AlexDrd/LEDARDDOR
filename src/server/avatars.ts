import type { SupabaseClient } from '@supabase/supabase-js'
import { isAvatarFile } from '@/lib/avatars'

/** Fichiers d'emojis de l'organisateur, par ordre alphabétique. */
export async function listAvatarFiles(db: SupabaseClient): Promise<string[]> {
  const { data, error } = await db.storage.from('media').list('emojis', { limit: 1000, sortBy: { column: 'name', order: 'asc' } })
  if (error) throw new Error(`emojis : ${error.message}`)
  return (data ?? []).map((f) => f.name).filter(isAvatarFile)
}
