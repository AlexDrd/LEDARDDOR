import { SupabaseBroadcaster } from './broadcaster'
import type { Deps } from './game-service'
import { requireEnv, getSupabaseAdmin } from './supabase-admin'
import { SupabaseGameStore } from './supabase-store'

const g = globalThis as unknown as { __dardDeps?: Deps }

/** Singleton par instance serveur (survit au rechargement à chaud en dev). */
export function getDeps(): Deps {
  g.__dardDeps ??= {
    store: new SupabaseGameStore(getSupabaseAdmin()),
    broadcaster: new SupabaseBroadcaster(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY')),
  }
  g.__dardDeps.introScreens = true
  return g.__dardDeps
}
