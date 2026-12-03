'use server'

import { headers } from 'next/headers'
import { getSessionClient } from '@/server/auth'
import { isHostEmail } from '@/lib/host-email'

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
  return { status: error ? 'error' : 'sent' }
}
