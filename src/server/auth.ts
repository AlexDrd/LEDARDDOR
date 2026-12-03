import { cookies } from 'next/headers'
import { createServerClient } from '@supabase/ssr'
import { requireEnv } from './supabase-admin'

export class HostOnlyError extends Error {}

/** Client Supabase lié aux cookies de la requête (session de l'animateur). */
export async function getSessionClient() {
  const store = await cookies()
  return createServerClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const c of list) store.set(c.name, c.value, c.options)
        } catch {
          // Appel depuis un composant serveur : le proxy se charge du rafraîchissement.
        }
      },
    },
  })
}

/** Lève HostOnlyError si l'utilisateur n'est pas connecté ou si son e-mail ≠ HOST_EMAIL (vide = personne). */
export async function requireHost(): Promise<{ email: string }> {
  const allowed = (process.env.HOST_EMAIL ?? '').trim().toLowerCase()
  if (!allowed) throw new HostOnlyError('Aucun animateur configuré')
  const { data } = await (await getSessionClient()).auth.getUser()
  const email = data.user?.email?.toLowerCase()
  if (!email || email !== allowed) throw new HostOnlyError('Réservé à l\'animateur')
  return { email }
}
