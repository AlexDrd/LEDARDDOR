import { jinglePath } from '@/lib/jingle'
import { SupabaseBroadcaster } from './broadcaster'
import { listAvatarFiles } from './avatars'
import type { Deps } from './game-service'
import { requireEnv, getSupabaseAdmin } from './supabase-admin'
import { SupabaseGameStore } from './supabase-store'
import { loadWheelConfig } from './wheel'

const g = globalThis as unknown as { __dardDeps?: Deps }

/** Singleton par instance serveur (survit au rechargement à chaud en dev). */
export function getDeps(): Deps {
  g.__dardDeps ??= {
    store: new SupabaseGameStore(getSupabaseAdmin()),
    broadcaster: new SupabaseBroadcaster(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY')),
  }
  // Rechargé à chaud en dev : le stockage gardé en mémoire n'aurait pas les méthodes ajoutées depuis.
  if (!(g.__dardDeps.store instanceof SupabaseGameStore)) g.__dardDeps.store = new SupabaseGameStore(getSupabaseAdmin())
  g.__dardDeps.introScreens = true
  g.__dardDeps.autoProgramme = true
  g.__dardDeps.wrongFx = Math.random
  g.__dardDeps.quizCacheMs = 10_000
  g.__dardDeps.saveJingle = async (file, wav) => {
    const { error } = await getSupabaseAdmin().storage.from('media')
      .upload(jinglePath(file), wav, { contentType: 'audio/wav', upsert: true, cacheControl: '60' })
    if (error) throw new Error(`cri d’équipe : ${error.message}`)
  }
  g.__dardDeps.listAvatars = () => listAvatarFiles(getSupabaseAdmin())
  g.__dardDeps.loadWheel = () => loadWheelConfig(getSupabaseAdmin())
  return g.__dardDeps
}
