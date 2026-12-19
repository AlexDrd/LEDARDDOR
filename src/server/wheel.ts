import type { SupabaseClient } from '@supabase/supabase-js'
import { ambiancePath, parseSlot, wheelDiskSlot, wheelSlot, wheelSoundSlot } from '@/lib/ambiance'
import type { WheelConfig } from '@/lib/wheel'
import { checkWheelConfig } from '@/lib/wheel-config'

/** Réglages de la roue : un fichier à côté des sons et images de la soirée. Rien de secret, tout est montré à l'écran. */
const CONFIG_PATH = 'ambiance/roue'

/** Réglages enregistrés, ou null si la roue n'a jamais été changée. Échoue si le rangement ne répond pas (jamais pris pour « rien »). */
export async function loadWheelConfig(db: SupabaseClient): Promise<WheelConfig | null> {
  const { data } = db.storage.from('media').getPublicUrl(CONFIG_PATH)
  // Adresse différente à chaque lecture : jamais une ancienne version gardée en cache.
  const res = await fetch(`${data.publicUrl}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(3000) })
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    // Supabase répond 400 ou 404 pour un fichier absent, avec « 404 » dans le corps.
    const status = (body as { statusCode?: unknown } | null)?.statusCode
    if (res.status === 404 || String(status) === '404') return null
    throw new Error(`réglages de la roue : ${res.status}`)
  }
  const check = checkWheelConfig(body)
  if (!check.ok) throw new Error(`réglages de la roue : ${check.error}`)
  return check.config
}

/** Fichiers de cases qui n'existent plus, parmi les noms rangés dans `ambiance/`. */
export function orphanFiles(names: string[], config: WheelConfig): string[] {
  const kept = new Set<string>(config.cases.flatMap((c) => [wheelSlot(c.id), wheelDiskSlot(c.id), wheelSoundSlot(c.id)]))
  return names.filter((n) => /^(?:roue|disque|son)-/.test(n) && parseSlot(n) !== null && !kept.has(n))
}

/** Enregistre les réglages, puis retire les images et sons des cases supprimées. */
export async function saveWheelConfig(db: SupabaseClient, config: WheelConfig): Promise<void> {
  const bucket = db.storage.from('media')
  const { error } = await bucket.upload(CONFIG_PATH, JSON.stringify(config), { contentType: 'application/json', upsert: true, cacheControl: '0' })
  if (error) throw new Error(`réglages de la roue : ${error.message}`)
  // Ménage sans gravité s'il échoue : il sera refait au prochain enregistrement.
  const { data } = await bucket.list('ambiance', { limit: 1000 })
  const orphans = orphanFiles((data ?? []).map((f) => f.name), config)
  if (orphans.length === 0) return
  const { error: failed } = await bucket.remove(orphans.map((n) => ambiancePath(parseSlot(n)!)))
  if (failed) console.warn('Anciennes images de la roue non retirées', failed.message)
}
