'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSessionClient, hasPassword } from '@/server/auth'
import { isHostEmail } from '@/lib/host-email'
import { NEXT_COOKIE, safeNext } from '@/lib/safe-next'

export type LoginState = { status: 'idle' | 'sent' | 'refused' | 'error' }
export type PasswordLoginState = { status: 'idle' | 'invalid' | 'error' }

/** Connexion par e-mail et mot de passe (animateur uniquement), puis retour à la page demandée. */
export async function signInWithPassword(_prev: PasswordLoginState, form: FormData): Promise<PasswordLoginState> {
  const email = String(form.get('email') ?? '').trim()
  const password = String(form.get('password') ?? '')
  // Même réponse pour une adresse non autorisée et un mauvais mot de passe : rien à deviner.
  if (!isHostEmail(email) || !password) return { status: 'invalid' }
  const supabase = await getSessionClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) return { status: error.status === 400 ? 'invalid' : 'error' }
  // Compte dont le mot de passe date d'avant la marque : on la pose, l'invitation disparaît.
  if (!hasPassword(data.user)) await supabase.auth.updateUser({ data: { has_password: true } })
  redirect(safeNext(String(form.get('suite') ?? '')))
}

/** Envoie le lien magique, mais seulement à l'adresse de l'animateur. */
export async function sendMagicLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '').trim()
  if (!isHostEmail(email)) return { status: 'refused' }
  const h = await headers()
  const origin = h.get('origin') ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`
  const { error } = await (await getSessionClient()).auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback`, shouldCreateUser: true },
  })
  if (error) return { status: 'error' }
  // Destination retrouvée par /auth/callback (même navigateur, comme le lien magique lui-même).
  ;(await cookies()).set(NEXT_COOKIE, safeNext(String(form.get('suite') ?? '')), {
    httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https'), maxAge: 3600, path: '/',
  })
  return { status: 'sent' }
}
