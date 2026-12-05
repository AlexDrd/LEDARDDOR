'use server'

import { cookies, headers } from 'next/headers'
import { getSessionClient } from '@/server/auth'
import { isHostEmail } from '@/lib/host-email'
import { NEXT_COOKIE, safeNext } from '@/lib/safe-next'

export type LoginState = { status: 'idle' | 'sent' | 'refused' | 'error' }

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
